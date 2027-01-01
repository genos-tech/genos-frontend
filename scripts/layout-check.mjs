/**
 * Real-browser layout check of the signed-in app at phone widths (MIP-1876, CI mode MIP-2871).
 *
 * For each main screen at each phone size it checks:
 *   1. no sideways scroll of the page (documentElement.scrollWidth > the window width);
 *   2. nothing wider than the window outside a scroller of its own: no element that sticks out past
 *      the left or right edge and is not clipped by an ancestor (a table or a tab strip that scrolls
 *      sideways inside its own box is fine);
 *   3. no control (button, link, field) is cut off: its box stays inside the window sideways, unless it
 *      sits in a scroller of its own, and a control that does not scroll with the page (position
 *      fixed or sticky: the tab bar, the composer, a dialog's close button) stays inside it
 *      vertically as well;
 *   4. the main controls of the screen are there and whole (the six tab bar items, the chat's Send).
 * A screen that shows no control at all fails too: a blank screen passes (1).
 * It prints counts and, for the first offenders, a selector (tag, id, role, aria-label, classes):
 * never the text of the page.
 *
 * TWO MODES.
 *   CI / mock (LAYOUT_MOCK=1): needs no backend. The browser answers every API request from the
 *   small fixtures in scripts/layout-mock.mjs, so the screens are the real built app with a made-up
 *   person, team, project and two chats. Sizes default to 390x844 and 360x740.
 *     npm i --no-save puppeteer-core@24.40.0      # uses the system Chrome, no download
 *     VITE_API_BASE_URL=http://127.0.0.1:8890/api/v2 VITE_DJANGO_URL=http://127.0.0.1:8890 \
 *       VITE_MEDIA_ROOT_DJANGO=http://127.0.0.1:8890/media VITE_WS_BASE_URL=http://127.0.0.1:8889 \
 *       VITE_COLLAB_URL=ws://127.0.0.1:8891 npx vite build
 *     npx vite preview --port 3100 --host 127.0.0.1 &
 *     LAYOUT_MOCK=1 node scripts/layout-check.mjs
 *   Manual / live: a signed-in session on a local stack with the demo workspace (screens: home, chats,
 *   tasks, notes, inbox, plans). jsdom lays nothing out, so a vitest test cannot do any of this.
 *     (cd ../genos-platform/docker && docker compose up -d)   # api 8890, sockets 8889
 *     npx vite --port 3100 --host 127.0.0.1                   # with the VITE_* of the compose frontend
 *     docker exec genos-api python manage.py create_reviewer_account --email you@example.test --apply --yes
 *     LAYOUT_EMAIL=you@example.test LAYOUT_PASSWORD=... node scripts/layout-check.mjs
 *
 * Optional: LAYOUT_BASE (default http://127.0.0.1:3100), LAYOUT_API_ORIGIN (mock mode, default
 * http://127.0.0.1:8890), LAYOUT_CHROME (default /usr/bin/google-chrome), LAYOUT_TEAM (default "Mock Team" /
 * "Genos Review"), LAYOUT_SIZES ("390x844,360x740" mock, "320x800,390x800" live), LAYOUT_SHOTS=<dir> to
 * save a screenshot per screen and size. Exit code 1 when any check fails. Run it on a LOCAL stack, never
 * on production.
 */
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";

const MOCK = process.env.LAYOUT_MOCK === "1";
const BASE = process.env.LAYOUT_BASE ?? "http://127.0.0.1:3100";
const API_ORIGIN = process.env.LAYOUT_API_ORIGIN ?? "http://127.0.0.1:8890";
const EMAIL = MOCK ? "mock@example.test" : process.env.LAYOUT_EMAIL;
const PASSWORD = MOCK ? "mock-password" : process.env.LAYOUT_PASSWORD;
const TEAM = process.env.LAYOUT_TEAM ?? (MOCK ? "Mock Team" : "Genos Review");
const SHOTS = process.env.LAYOUT_SHOTS;
const SIZES = (process.env.LAYOUT_SIZES ?? (MOCK ? "390x844,360x740" : "320x800,390x800"))
    .split(",")
    .map((s) => s.split("x").map(Number));
// The bottom tab bar's buttons (the class came with MIP-2932; the label is what older builds have).
const TABBAR_BUTTONS = 'nav.bottom-tab-bar button, nav[aria-label="Main navigation"] button';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!EMAIL || !PASSWORD) {
    console.error(
        "Set LAYOUT_EMAIL and LAYOUT_PASSWORD (a local demo/reviewer account), or LAYOUT_MOCK=1."
    );
    process.exit(2);
}

/**
 * A screen is a list of steps, then the `expect` list of main controls that must be on it and whole.
 * Step: { url } (in-app navigation: a full page load drops the in-memory session), { tab } (a bottom
 * tab bar item by its text), { text } (the smallest button, link or row that starts with it),
 * { css } (the first element that matches), { key } (a key press, to close a sheet). `after` steps
 * run once the screen is measured.
 */
const MOCK_SCREENS = [
    { name: "home", steps: [{ url: "/workspace/genos" }] },
    { name: "chat-list", steps: [{ url: "/workspace/chat/dm" }], expect: ["tabbar"] },
    {
        name: "chat",
        steps: [{ text: "A second message" }],
        expect: ["tabbar", { text: "Send" }],
    },
    { name: "inbox", steps: [{ tab: "Inbox" }], expect: ["tabbar"] },
    { name: "tasks", steps: [{ tab: "Tasks" }], expect: ["tabbar"] },
    { name: "project", steps: [{ url: "/workspace/tasks/project/1" }], expect: ["tabbar"] },
    {
        name: "create-task",
        steps: [{ css: 'button[aria-label="Create task"]' }],
        after: [{ key: "Escape" }],
    },
    { name: "notes", steps: [{ url: "/workspace/notes" }], expect: ["tabbar"] },
    { name: "todo", steps: [{ tab: "To-Do" }], after: [{ key: "Escape" }] },
    { name: "more-sheet", steps: [{ tab: "More" }] },
    { name: "settings", steps: [{ text: "Settings" }], after: [{ key: "Escape" }] },
];

const LIVE_SCREENS = [
    { name: "home", steps: [{ url: "/workspace/genos" }] },
    { name: "chats", steps: [{ tab: "Chats" }] },
    { name: "tasks", steps: [{ tab: "Tasks" }] },
    { name: "notes", steps: [{ tab: "Notes" }] },
    { name: "inbox", steps: [{ tab: "Inbox" }] },
    { name: "plans", steps: [{ url: "/workspace/plans" }] },
];

/** Runs in the page. Returns counts, and a selector for the first offenders of each kind. */
const measure = (expectList, tabbarButtons) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const visible = (el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
            r.width > 0 &&
            r.height > 0 &&
            s.visibility !== "hidden" &&
            s.display !== "none" &&
            Number(s.opacity) > 0 &&
            !el.closest("[aria-hidden='true'], [inert]")
        );
    };
    const selectorOf = (el) => {
        const cls = [...el.classList]
            .filter((c) => !/^(css-|Mui)/.test(c))
            .slice(0, 2)
            .map((c) => "." + c)
            .join("");
        const label = el.getAttribute("aria-label");
        return (
            el.tagName.toLowerCase() +
            (el.id ? "#" + el.id : "") +
            cls +
            (el.getAttribute("role") ? `[role=${el.getAttribute("role")}]` : "") +
            (label ? `[aria-label="${label.slice(0, 24)}"]` : "")
        );
    };
    const ancestors = function* (el) {
        for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement)
            yield a;
    };
    // A control inside an ancestor that scrolls sideways stays reachable by scrolling it.
    const inOwnScroller = (el) => {
        for (const a of ancestors(el)) {
            const ox = getComputedStyle(a).overflowX;
            if ((ox === "auto" || ox === "scroll") && a.scrollWidth > a.clientWidth) return true;
        }
        return false;
    };
    // The part of the element an ancestor that clips (overflow other than visible) leaves showing.
    const shownRect = (el) => {
        const r = el.getBoundingClientRect();
        let left = r.left;
        let right = r.right;
        for (const a of ancestors(el)) {
            const s = getComputedStyle(a);
            if (s.position === "fixed" && a !== el) break;
            if (["hidden", "clip", "auto", "scroll"].includes(s.overflowX)) {
                const ar = a.getBoundingClientRect();
                left = Math.max(left, ar.left);
                right = Math.min(right, ar.right);
            }
        }
        return { left, right };
    };

    const controls = [
        ...document.querySelectorAll(
            'a[href], button, input, select, textarea, [role="button"], [role="tab"], [role="menuitem"], [contenteditable="true"]'
        ),
    ].filter(visible);

    // A box that is cut by the window edge: part of it is inside, part outside. A box wholly outside
    // is off-canvas on purpose (a skip link, a closed drawer), and no check can tell it from a bug.
    const straddlesSideways = (r) =>
        r.right > 0 && r.left < vw && (r.right > vw + 1 || r.left < -1);
    const straddlesVertically = (r) =>
        r.bottom > 0 && r.top < vh && (r.bottom > vh + 1 || r.top < -1);
    // Does the control stay put while the page scrolls (fixed or sticky, with no scroller of its own
    // between it and that)? Below the fold of a sheet that scrolls inside is not cut off.
    const staysPut = (el) => {
        for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (s.position === "fixed" || s.position === "sticky") return true;
            if (
                (s.overflowY === "auto" || s.overflowY === "scroll") &&
                a.scrollHeight > a.clientHeight
            ) {
                return false;
            }
        }
        return false;
    };

    // 3. cut-off controls
    const cut = controls.filter((el) => {
        const r = el.getBoundingClientRect();
        if (inOwnScroller(el)) return false;
        return straddlesSideways(r) || (staysPut(el) && straddlesVertically(r));
    });

    // 2. wider than the window, outside a scroller
    const wide = [...document.body.querySelectorAll("*")].filter((el) => {
        if (!visible(el)) return false;
        const s = getComputedStyle(el);
        if (s.position === "fixed") return false;
        const { left, right } = shownRect(el);
        return straddlesSideways({ left, right });
    });

    // 4. the main controls of this screen
    const missing = [];
    for (const want of expectList) {
        if (want === "tabbar") {
            const items = [...document.querySelectorAll(tabbarButtons)];
            const whole = items.filter((b) => {
                const r = b.getBoundingClientRect();
                return r.width > 0 && r.left >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
            });
            if (items.length < 5 || whole.length !== items.length) {
                missing.push(`tab bar (${whole.length}/${items.length} items whole)`);
            }
        } else if (want.text) {
            const el = controls.find((c) => (c.textContent || "").trim() === want.text);
            if (!el) missing.push(`control "${want.text}" not found`);
            else {
                const r = el.getBoundingClientRect();
                if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) {
                    missing.push(`${selectorOf(el)} outside the window`);
                }
            }
        }
    }
    const pageScroll = document.documentElement.scrollWidth;
    return {
        vw,
        pageScroll,
        controls: controls.length,
        cut: cut.map(selectorOf),
        wide: wide.map(selectorOf),
        missing,
    };
};

const run = async () => {
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
    const browser = await puppeteer.launch({
        executablePath: process.env.LAYOUT_CHROME ?? "/usr/bin/google-chrome",
        headless: true,
        args: ["--no-sandbox"],
    });
    let failures = 0;
    try {
        for (const [width, height] of SIZES) {
            const context = await browser.createBrowserContext(); // fresh storage: no session carried over
            const page = await context.newPage();
            await page.setViewport({
                width,
                height,
                isMobile: true,
                hasTouch: true,
                deviceScaleFactor: 1,
            });
            if (MOCK) {
                const { installMock } = await import("./layout-mock.mjs");
                await installMock(page, {
                    appOrigin: new URL(BASE).origin,
                    apiOrigins: [API_ORIGIN],
                });
            }
            await page.goto(`${BASE}/signin`, { waitUntil: "networkidle2" });
            await page.type('input[name="email"]', EMAIL);
            await page.type('input[name="password"]', PASSWORD);
            await page.click('button[type="submit"]');
            await page.waitForFunction(
                () =>
                    location.pathname.startsWith("/jointeam") ||
                    location.pathname.startsWith("/workspace"),
                { timeout: 30000 }
            );
            if (page.url().includes("/jointeam")) {
                await page.waitForFunction(
                    (t) =>
                        // With one workspace the page opens it by itself (MIP-4255).
                        location.pathname.startsWith("/workspace") ||
                        [...document.querySelectorAll("*")].some(
                            (e) => e.children.length === 0 && e.textContent.trim() === t
                        ),
                    { timeout: 30000 },
                    TEAM
                );
                await page.evaluate((t) => {
                    [...document.querySelectorAll("*")]
                        .find((e) => e.children.length === 0 && e.textContent.trim() === t)
                        ?.click();
                }, TEAM);
            }
            await page.waitForFunction(() => location.pathname.startsWith("/workspace"), {
                timeout: 30000,
            });
            const settle = async () => {
                await page.waitForNetworkIdle({ idleTime: 500, timeout: 6000 }).catch(() => {});
                await sleep(MOCK ? 1500 : 3500);
            };
            await settle();

            const doStep = async (step) => {
                // A field that holds focus hides the tab bar by design (the keyboard is up): let go first.
                await page.evaluate(() => document.activeElement?.blur?.());
                await sleep(400);
                if (step.key) {
                    await page.keyboard.press(step.key);
                    await sleep(1200);
                    return;
                }
                if (step.url) {
                    await page.evaluate((u) => {
                        history.pushState({}, "", u);
                        window.dispatchEvent(new PopStateEvent("popstate"));
                    }, step.url);
                    return;
                }
                const ok = await page.evaluate(
                    (s, tabbarButtons) => {
                        let el = null;
                        if (s.tab) {
                            el = [...document.querySelectorAll(tabbarButtons)].find((e) =>
                                (e.textContent || "").trim().startsWith(s.tab)
                            );
                        } else if (s.css) {
                            el = document.querySelector(s.css);
                        } else if (s.text) {
                            el = [
                                ...document.querySelectorAll(
                                    'button, a, [role="button"], [role="tab"], [role="menuitem"], li, div, span'
                                ),
                            ]
                                .filter((e) => (e.textContent || "").trim().startsWith(s.text))
                                .sort((a, b) => a.textContent.length - b.textContent.length)[0];
                        }
                        if (!el) return false;
                        el.click();
                        return true;
                    },
                    step,
                    TABBAR_BUTTONS
                );
                if (!ok) throw new Error(`step not found: ${JSON.stringify(step)}`);
            };

            for (const screen of MOCK ? MOCK_SCREENS : LIVE_SCREENS) {
                const problems = [];
                let m = null;
                try {
                    for (const step of screen.steps) await doStep(step);
                    await settle();
                    // Blur again: a screen that opens on a focused field would hide the tab bar.
                    await page.evaluate(() => document.activeElement?.blur?.());
                    await sleep(600);
                    m = await page.evaluate(measure, screen.expect ?? [], TABBAR_BUTTONS);
                } catch (e) {
                    problems.push(
                        `could not reach the screen (${String(e.message).slice(0, 80)})`
                    );
                }
                if (m) {
                    if (m.pageScroll > m.vw)
                        problems.push(`page scrolls sideways (${m.pageScroll} > ${m.vw})`);
                    if (m.wide.length)
                        problems.push(
                            `${m.wide.length} wider than the window, first: ${m.wide.slice(0, 3).join(" ; ")}`
                        );
                    if (m.cut.length)
                        problems.push(
                            `${m.cut.length} controls cut off, first: ${m.cut.slice(0, 3).join(" ; ")}`
                        );
                    if (m.missing.length) problems.push(`main controls: ${m.missing.join(", ")}`);
                    if (m.controls === 0) problems.push("no control rendered");
                }
                if (SHOTS) await page.screenshot({ path: `${SHOTS}/${screen.name}-${width}.png` });
                for (const step of screen.after ?? []) await doStep(step).catch(() => {});
                if (problems.length) failures++;
                console.log(
                    `${problems.length ? "FAIL" : "ok  "} ${width}x${height} ${screen.name.padEnd(11)} controls=${m?.controls ?? 0} ${problems.join(" | ")}`
                );
            }
            await context.close();
        }
    } finally {
        await browser.close();
    }
    console.log(failures ? `${failures} screen(s) failed` : "all screens ok");
    return failures;
};

process.exit((await run()) ? 1 : 0);
