/* Web Push + app-shell service worker.
 *
 * Still hand-written rather than vite-plugin-pwa/Workbox — we want to own
 * these caching rules explicitly, because the wrong one silently serves a
 * stale app forever. (This file previously said "no precaching, just push
 * delivery"; the shell/asset caching below is a deliberate reversal of
 * that, added for offline tolerance. Push is unchanged.)
 *
 * Push: the server sends { title, body, icon?, url?, team_id?, tag? }; we show it,
 * and on click we focus an existing app tab (and tell it to navigate) or
 * open a new one at the deep-link URL.
 *
 * We also postMessage any open tab about the push channel itself — that a
 * push arrived (`push-received`) and that the browser rotated the
 * subscription (`push-subscription-changed`). Both are things only this
 * worker can see and only the page can act on; `pushBridge.ts` is the other
 * end of each. See those handlers for why they exist.
 *
 * Caching rules, and why each is what it is:
 *
 *   • Navigations → NETWORK-FIRST, falling back to the cached shell.
 *     Cache-first here would re-create the exact bug we fixed by adding
 *     `Cache-Control: no-cache` to index.html: a deployed change that
 *     users never see. Network-first means a fresh deploy always wins
 *     when online, and offline still gets an app instead of a browser
 *     error page.
 *   • /assets/** → CACHE-FIRST. Vite content-hashes these, so a given
 *     URL's bytes never change; a new deploy requests new filenames.
 *     What no build in use names is dropped (`dropUnusedCode` below).
 *   • Everything else → passthrough, deliberately. The API, media and
 *     sockets are all cross-origin, so the same-origin guard already
 *     excludes them, and caching API responses is explicitly out of
 *     scope: stale task or chat data is worse than an honest error.
 *
 * The app's own offline data lives in IndexedDB (chat/task/note caches
 * and Yjs docs) — this worker only makes the shell reachable so that
 * layer gets a chance to render.
 */

const CACHE_VERSION = "v1";
const SHELL_CACHE = `genos-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `genos-assets-${CACHE_VERSION}`;
// A tap on "Join" that has to open the app (`noticeTaps.ts` reads it).
const HUDDLE_JOIN_CACHE = "huddle-join";
const HUDDLE_JOIN_KEY = "/__huddle-join";

// Every SPA route is rewritten to index.html by the static server, so one
// cache entry serves as the fallback for all of them.
const SHELL_URL = "/";

self.addEventListener("install", (event) => {
    // Activate immediately so the first subscription works without a reload.
    self.skipWaiting();
    // Warm the shell so the very first offline visit has something to show.
    // The `.catch` is load-bearing, not defensive noise: a rejected
    // `waitUntil` fails installation, the worker never activates, and push
    // delivery — this worker's original job — dies with it. An empty shell
    // cache just means the fallback is unavailable until the first online
    // navigation fills it.
    event.waitUntil(
        caches
            .open(SHELL_CACHE)
            .then((cache) => cache.add(SHELL_URL))
            .catch(() => {})
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        (async () => {
            // Drop caches from older versions of this worker. Bumping
            // CACHE_VERSION is the kill switch for a bad cached shell:
            // sw.js is served with `Cache-Control: no-cache`, so browsers
            // revalidate it on navigation and a fix propagates promptly.
            const keep = [SHELL_CACHE, ASSET_CACHE, HUDDLE_JOIN_CACHE];
            const names = await caches.keys();
            await Promise.all(
                names.map((name) => (keep.includes(name) ? undefined : caches.delete(name)))
            );
            await self.clients.claim();
        })().catch(() => {})
    );
});

// Store a copy without blocking the response the page is waiting on.
const putInCache = (cacheName, key, response) => {
    const copy = response.clone();
    caches
        .open(cacheName)
        .then((cache) => cache.put(key, copy))
        .catch(() => {});
};

// A page load is not always the app: opening a file's address is one too. Every page of the app is
// HTML, so nothing else is kept as the offline start page.
const isHtml = (response) => /^text\/html\b/i.test(response.headers.get("Content-Type") || "");

const networkFirstShell = async (request) => {
    try {
        const response = await fetch(request);
        if (response && response.ok && isHtml(response)) {
            putInCache(SHELL_CACHE, SHELL_URL, response);
        }
        return response;
    } catch (err) {
        const cached = await caches.match(SHELL_URL);
        if (cached) return cached;
        // Nothing cached yet — let the browser show its own offline page,
        // which is more honest than a blank screen we invented.
        throw err;
    }
};

const cacheFirstAsset = async (request) => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response && response.ok) putInCache(ASSET_CACHE, request, response);
    return response;
};

// Stored code that nothing uses is dropped. The build publishes its files with an id
// (scripts/buildFiles.ts) and writes the id into its page. Files go only when the offline page,
// that list and every open window name the same build, and the files of the build known before
// it stay as well (a page restored from the back/forward cache). Any doubt keeps everything.
const BUILD_FILES_URL = "/build-files.json";
// Kept in the shell cache: the file lists of the last two builds seen here.
const KNOWN_BUILDS_URL = "/__known-builds";
const BUILD_ANSWER_TIMEOUT_MS = 3000;

const buildNamedIn = (html) => {
    const match = /<meta name="genos-build" content="([a-zA-Z0-9]+)"/.exec(html);
    return match ? match[1] : null;
};

const isFileList = (files) =>
    Array.isArray(files) &&
    files.length > 0 &&
    files.every((file) => typeof file === "string" && file.startsWith("/assets/"));

const rememberBuild = async (shellCache, current) => {
    const stored = await shellCache.match(KNOWN_BUILDS_URL);
    let known = stored ? await stored.json() : [];
    if (!known[0] || known[0].build !== current.build) {
        known = [current, ...known.filter((entry) => entry.build !== current.build)].slice(0, 2);
        await shellCache.put(KNOWN_BUILDS_URL, new Response(JSON.stringify(known)));
    }
    return known;
};

const buildOfClient = (client) =>
    new Promise((resolve) => {
        const channel = new MessageChannel();
        const done = (build) => {
            clearTimeout(timer);
            channel.port1.close();
            resolve(build);
        };
        const timer = setTimeout(() => done(null), BUILD_ANSWER_TIMEOUT_MS);
        channel.port1.onmessage = (event) => done((event.data && event.data.build) || null);
        if (!postToClient(client, { type: "which-build" }, channel.port2)) done(null);
    });

const dropUnusedCode = async (build) => {
    const shellCache = await caches.open(SHELL_CACHE);
    const shell = await shellCache.match(SHELL_URL);
    if (!shell) return;
    const html = await shell.text();
    if (buildNamedIn(html) !== build) return;

    const response = await fetch(BUILD_FILES_URL, { cache: "no-store" });
    if (!response.ok) return;
    const list = await response.json();
    if (list.build !== build || !isFileList(list.files)) return;
    const listed = new Set(list.files);
    const referenced = html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g);
    if ([...referenced].some(([, file]) => !listed.has(file))) return;

    const known = await rememberBuild(shellCache, { build, files: list.files });
    if (known.length < 2) return;

    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.length === 0) return;
    const builds = await Promise.all(windows.map(buildOfClient));
    if (builds.some((other) => other !== build)) return;

    const keep = new Set(known.flatMap((entry) => entry.files));
    const assetCache = await caches.open(ASSET_CACHE);
    const stored = await assetCache.keys();
    await Promise.all(
        stored
            .filter((request) => !keep.has(new URL(request.url).pathname))
            .map((request) => assetCache.delete(request))
    );
};

self.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.type !== "drop-unused-code" || typeof data.build !== "string") return;
    event.waitUntil(dropUnusedCode(data.build).catch(() => {}));
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    // Never touch mutations: a cached POST/PATCH would be a correctness bug,
    // not a staleness one.
    if (request.method !== "GET") return;

    let url;
    try {
        url = new URL(request.url);
    } catch {
        return;
    }

    // Cross-origin (API, media, sockets, analytics) passes straight through.
    if (url.origin !== self.location.origin) return;
    // Defensive: same-origin API paths would only exist behind a future
    // proxy, and they must never be served from cache.
    if (url.pathname.startsWith("/api/")) return;

    if (request.mode === "navigate") {
        event.respondWith(networkFirstShell(request));
        return;
    }

    if (url.pathname.startsWith("/assets/")) {
        event.respondWith(cacheFirstAsset(request));
    }
});

// App-icon badge (the counter chip on the installed app). Whoever is on
// screen owns it: the page (`useAppBadge`) while the app is open, this worker
// while it is not, which is the only time the page can't maintain it. So the
// worker WRITES the badge only when no window of the app is visible. A write
// made over an open app replaces the page's correct number with the server's,
// and the page, whose own count has not changed, has no reason to write it
// back; that was the "badge keeps climbing / stays wrong until the next
// notification" report. When the app comes back the page re-applies its own
// count (`useAppBadge` listens for the return).
//
// The server sends `badge_count` when it knows the number; absent that we
// increment locally so the chip still reflects "something new". That local
// count lives in worker memory, so it restarts from 0 whenever the browser
// stops the worker; it is a fallback, not a source of truth.
//
// Two steps on purpose. `rememberBadge` is synchronous and runs first in the
// push handler, so the count follows PUSH order: the newest push's number (the
// server's, or the local +1) is the one that stands, however the window
// lookups happen to finish. Only the write (`showBadge`) waits for the lookup,
// and it writes the CURRENT count rather than one captured at push time, so a
// slow lookup for an older push can't put the older number on the icon.
let localBadgeCount = 0;

const rememberBadge = (count) => {
    localBadgeCount = Math.max(0, count);
};

const showBadge = () => {
    if (typeof self.navigator === "undefined") return;
    if (typeof self.navigator.setAppBadge !== "function") return;
    // Unsupported surfaces reject; never let that break push handling.
    self.navigator.setAppBadge(localBadgeCount).catch(() => {});
};

// Tell any open tab that a push arrived, so it can catch up on the data the
// push implies instead of waiting for a timer.
//
// The specific gap this closes: an inbox item filed by a backend cron (a
// reminder coming due) has no socket event, because that event is relayed by
// whichever client's request created the item and a cron has no client. The
// page therefore learns about the row from a poll, or not until a reload. A
// push is the one signal that is already correctly timed — it just wasn't
// being shared with the page.
//
// `tag` is the whole message: the server's reminder tags are
// `"<kind>:<reminder_id>"` (`message_reminders.fire`), so it says both what
// kind of thing arrived and which one — enough for the page to decide whether
// to sync, and to dedupe against a card shown for the same thing. (There is
// no `category` in the payload to forward; the tag prefix is it.)
const postToClient = (client, message, port) => {
    try {
        // One argument when there is no port: a trailing `undefined` transfer
        // list is a different call, and the page's tests match on the shape.
        if (port) client.postMessage(message, [port]);
        else client.postMessage(message);
        return true;
    } catch (e) {
        // A tab that went away mid-iteration must not break the card.
        return false;
    }
};

// Tag prefixes the page announces for itself when it is on screen. MUST match
// `isReminderTag` in `src/services/notifications/reminderNotice.ts` — the two
// are one contract, and a kind added there but not here goes back to putting
// an OS card on top of an open tab.
const PAGE_ANNOUNCED_TAG_PREFIXES = ["message_reminder:", "todo_reminder:", "task_reminder:"];

const isPageAnnouncedTag = (tag) =>
    PAGE_ANNOUNCED_TAG_PREFIXES.some(
        (prefix) => tag.startsWith(prefix) && tag.length > prefix.length
    );

// WebKit (Safari, every browser on an iPhone, and the app added to an iPhone's
// Home Screen) gives a push NO exemption for a visible page: a push that ends
// without `showNotification` counts as silent, whatever is on screen, and after
// three silent pushes WebKit removes the push subscription
// (`maxSilentPushCount` in WebKit's webpushd). Chrome allows the quiet push
// while a tab is focused; WebKit does not. So on WebKit the worker never offers
// a tab the choice, and every push shows its card (MIP-2924). A WebKit user
// agent says AppleWebKit and, unlike Chrome, Edge and Samsung Internet, no
// "Chrome/" (Chrome on iOS says "CriOS/", and it is WebKit too).
const pushMustAlwaysShowCard = () => {
    const ua = (self.navigator && self.navigator.userAgent) || "";
    return /AppleWebKit/.test(ua) && !/Chrome\//.test(ua);
};

// How long to wait for a tab to say it will announce a push itself. Short,
// because the card is the fallback and a late card is worse than a prompt one;
// long enough for a main thread busy with a render.
const ANNOUNCE_ACK_TIMEOUT_MS = 1500;

/**
 * Ask the tabs that are ON SCREEN to announce this push themselves, and report
 * which of them took it.
 *
 * Why ask, rather than just read `visibilityState` and stay quiet: this worker
 * claims pages that were loaded before it (`skipWaiting` + `clients.claim`), so
 * a long-lived tab can be running a bundle that predates this handshake. Such a
 * tab suppresses its own notice on every push, on the understanding that a card
 * was shown for it — so deciding to skip the card on its behalf would leave the
 * reminder with no surface at all, for as long as that tab stays open. A tab
 * that answers is the only tab we can safely be silent for.
 */
const askVisibleClientsToAnnounce = async (clientsList, message) => {
    const asked = clientsList.filter((client) => client.visibilityState === "visible");
    // `asks`: a tab that declines is told afterwards whether a card came.
    const question = { ...message, asks: true };
    const answers = await Promise.all(
        asked.map(
            (client) =>
                new Promise((resolve) => {
                    // A port rather than the worker's own `message` listener:
                    // `includeUncontrolled` tabs have no `controller` to post
                    // back through, and they are exactly the tabs that need
                    // this. The port is transferred, so it works either way.
                    const channel = new MessageChannel();
                    const timer = setTimeout(() => resolve(false), ANNOUNCE_ACK_TIMEOUT_MS);
                    channel.port1.onmessage = (event) => {
                        clearTimeout(timer);
                        resolve(!!(event.data && event.data.handled));
                    };
                    if (!postToClient(client, question, channel.port2)) {
                        clearTimeout(timer);
                        resolve(false);
                    }
                })
        )
    );
    return asked.filter((_, i) => answers[i]);
};

/**
 * Deliver one push: decide who shows it, show it, and tell every open tab it
 * arrived.
 *
 * This is where the app's single notification rule is enforced for reminders:
 * the tab you are working in raises an in-app toast, and the OS card is for
 * when you are not. Every other category gets that for free, because
 * the server skips the push for a device that is in use
 * (`presence_scope="device"` in `webpush_dispatch.py`). Reminders deliberately
 * opt out of that gate (`presence_scope="ignore"`) so a rotted subscription
 * cannot swallow them — which left them as the one kind that put an OS card
 * over an open tab while every other kind quietly toasted. The choice it gave
 * up therefore has to be made here instead.
 *
 * Declining to show a card is only allowed because a visible client exists;
 * that is the carve-out in `userVisibleOnly`, and it is why the decision is
 * keyed on `visibilityState` and not on, say, whether a tab is merely open.
 * WebKit has no such carve-out, so there the card is always shown
 * (`pushMustAlwaysShowCard`).
 */
const deliverPush = async (data, title, options) => {
    let clientsList = [];
    try {
        clientsList = await self.clients.matchAll({
            type: "window",
            includeUncontrolled: true,
        });
    } catch (e) {
        // No tab open is the normal case for a push; carry on and show a card.
        clientsList = [];
    }

    // "Not now" is passed on by an open app. Without one it could tell nobody, so it is not offered.
    if (data.huddle && options.actions && !clientsList.some(isAppPage)) {
        options.actions = options.actions.filter((action) => action.action !== "dismiss");
    }

    // The page owns the icon while any window is on screen (see the badge
    // block above). Written ahead of the card, so the icon never waits on
    // it. An unreported `visibilityState` counts as not visible, as it does
    // for the announce handshake below.
    if (!clientsList.some((client) => client.visibilityState === "visible")) showBadge();

    const message = {
        type: "push-received",
        tag: data.tag || "",
        url: data.url || "",
    };

    let announcing = [];
    if (isPageAnnouncedTag(message.tag) && !pushMustAlwaysShowCard()) {
        announcing = await askVisibleClientsToAnnounce(clientsList, message);
    }

    let shown = announcing.length > 0;
    if (!shown) {
        try {
            await self.registration.showNotification(title, options);
            shown = true;
        } catch (e) {
            // Nothing left to try. The tabs are told below that no card came,
            // and one of them raises its own.
        }
    }

    // Every tab that does not announce it itself still needs the data signal,
    // also one that was asked and declined: the card may have failed. It is also what
    // keeps this at one card: a page waits for it before it raises its own,
    // because a page's card and this worker's do not replace each other, even
    // with the same tag.
    for (const client of clientsList) {
        if (announcing.indexOf(client) !== -1) continue;
        postToClient(client, { ...message, shown });
    }
};

self.addEventListener("push", (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (e) {
        data = {};
    }
    // Counted here, synchronously; written in `deliverPush` once we know
    // whether a window is on screen.
    rememberBadge(typeof data.badge_count === "number" ? data.badge_count : localBadgeCount + 1);
    const title = data.title || "New notification";
    const options = {
        body: data.body || "",
        // Card icon: what the server supplies (the sender's avatar, or the
        // Claude / ChatGPT mark for a change made through a connected app),
        // else the app icon.
        // Opaque variants on purpose: the brand mark itself is transparent,
        // and notification surfaces composite it on their own background
        // (black on some Android themes), which would swallow a dark logo.
        icon: data.icon || "/icons/icon-192.png",
        // Android status-bar glyph. The server sends a monochrome silhouette
        // (`/ai-apps/*-badge-96.png`) for connected-app changes, since the OS
        // uses only its alpha channel; without one, the app icon as before.
        // (Not `badge_count`: that is the number on the installed app's icon.)
        badge: data.badge || "/icons/icon-192.png",
        tag: data.tag || undefined,
        // A chat has one card, for its latest message. Replaced without this, the new message
        // would only change the entry in the computer's list, and nobody would see it come.
        renotify: !!data.tag && data.silent !== true,
        // Large hero image (Chrome desktop/Android), when supplied.
        image: data.image || undefined,
        // Action buttons, e.g. [{ action: "open", title: "Open" }].
        // notificationclick opens data.url for any action (incl. body click).
        actions: Array.isArray(data.actions) ? data.actions : undefined,
        // Keep the card until the user dismisses it (vs. auto-hide). The server
        // no longer asks for it: every card goes away by itself and stays in
        // the computer's list.
        requireInteraction: data.requireInteraction === true,
        // Suppress the OS sound/vibration when the server asks (per-category).
        silent: data.silent === true,
        data: { url: data.url || "/", team: data.team_id, huddle: data.huddle },
    };
    event.waitUntil(deliverPush(data, title, options));
});

// The browser can retire a push subscription on its own — Chrome does it when
// the push service rotates its endpoint, and a `permissions` change can too.
// Until now nothing noticed: the page only re-subscribes on load, so a device
// stayed silently unsubscribed until its next reload, which for a long-lived
// laptop tab can be days. That is one of the two ways a device ends up
// receiving no reminders while another device on the same account gets them.
//
// The worker can restore the browser's half itself (re-subscribing with the
// same VAPID key it was given), but it CANNOT tell the server: that needs the
// user's access token, which lives in the page. So do both halves — resubscribe
// here, and ask any open tab to re-register the new endpoint. With no tab open
// the page's own boot-time `ensurePushSubscription` picks it up, which is why
// the resubscribe is worth doing even when nobody is listening.
self.addEventListener("pushsubscriptionchange", (event) => {
    event.waitUntil(
        (async () => {
            const key =
                event.oldSubscription && event.oldSubscription.options
                    ? event.oldSubscription.options.applicationServerKey
                    : null;
            let renewed = null;
            try {
                renewed =
                    event.newSubscription ||
                    (key
                        ? await self.registration.pushManager.subscribe({
                              userVisibleOnly: true,
                              applicationServerKey: key,
                          })
                        : null);
            } catch (e) {
                // Subscribing can fail (permission revoked, no network). The
                // page's next boot retries; nothing else to do from here.
            }
            const allClients = await self.clients.matchAll({
                type: "window",
                includeUncontrolled: true,
            });
            for (const client of allClients) {
                client.postMessage({
                    type: "push-subscription-changed",
                    endpoint: renewed ? renewed.endpoint : "",
                });
            }
        })()
    );
});

// A window the app itself runs in. The public pages share its origin and hear no tap.
const isAppPage = (client) => client.url.startsWith(`${self.location.origin}/workspace`);

// The tab that is in a call, by the lock it holds (`features/huddle/ringing.ts`).
const tabInCall = async (clientList) => {
    try {
        const { held } = await self.navigator.locks.query();
        const lock = held.find((other) => other.name === "genos-huddle-in-call");
        return lock && clientList.find((client) => client.id === lock.clientId);
    } catch (e) {
        return undefined;
    }
};

// A tap on a huddle's notification (MIP-3895): "Join", "Not now", or the card itself. The open app
// acts on it without loading again, which would cut a running call. `noticeTaps.ts` is the other end.
const onHuddleTap = async (action, huddle, url, team) => {
    const message = {
        type: "huddle-notice",
        action: action || "open",
        huddleId: huddle.huddleId,
        channelId: huddle.channelId,
        url,
    };
    const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const apps = allClients.filter(isAppPage);
    const app = (await tabInCall(apps)) || apps[0];
    if (action === "dismiss") {
        // Nothing comes to the front. With no window open, the card is only closed.
        if (app) app.postMessage(message);
        return;
    }
    if (app) {
        // Told first: a browser that refuses to bring the window forward must not lose the tap.
        app.postMessage(message);
        await app.focus();
        return;
    }
    // Left for the page this opens: it can read it, and no link can write it.
    if (action === "join") {
        const cache = await caches.open(HUDDLE_JOIN_CACHE);
        const kept = JSON.stringify({ channelId: huddle.channelId, team, at: Date.now() });
        await cache.put(HUDDLE_JOIN_KEY, new Response(kept));
    }
    if (self.clients.openWindow) {
        const opened = new URL(url);
        if (!opened.hash) opened.hash = "from-notification";
        await self.clients.openWindow(opened.href);
    }
};

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    // The badge is deliberately left alone. Opening ONE notification does
    // not read everything else, so zeroing it showed 0 over unread items.
    // And with the app already open and visible, focusing the tab fires no
    // visibility change, so the page never wrote its real count back and the
    // 0 stayed. The page re-applies its own count when the app opens or
    // returns (`useAppBadge`).
    const rawUrl = (event.notification.data && event.notification.data.url) || "/";
    const target = new URL(rawUrl, self.location.origin);
    // The page changes to the team it is about (`openInTeam.ts`, MIP-4157).
    const team = event.notification.data && event.notification.data.team;
    if (team) target.searchParams.set("team", team);
    const huddle = event.notification.data && event.notification.data.huddle;
    if (huddle) {
        event.waitUntil(onHuddleTap(event.action, huddle, target.href, team));
        return;
    }
    const targetUrl = target.href;

    event.waitUntil(
        (async () => {
            const allClients = await self.clients.matchAll({
                type: "window",
                includeUncontrolled: true,
            });
            // Reuse an existing app tab: focus it and let the page navigate
            // (SPA route + the URL-preview modal) rather than a full reload.
            for (const client of allClients) {
                if (client.url.startsWith(self.location.origin)) {
                    await client.focus();
                    client.postMessage({ type: "notification-click", url: targetUrl });
                    return;
                }
            }
            // No tab open: open one at the deep-link URL. The hash says that a notification of
            // Genos opens it, so the page does not take it for a link of another program and
            // hand it to the Mac app (`openLinksInApp.ts`, MIP-3779). The page takes it off.
            if (self.clients.openWindow) {
                const opened = new URL(targetUrl);
                if (!opened.hash) opened.hash = "from-notification";
                await self.clients.openWindow(opened.href);
            }
        })()
    );
});
