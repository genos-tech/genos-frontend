// The phone app opens this before its first page of the web app (MIP-3847). Its web view keeps
// nothing when the app is closed, so the app keeps the code files and hands them back here. This
// page puts them where public/sw.js serves /assets/ from, and goes on: the web app then finds its
// code and asks the network for none of it.
//
// Whatever goes wrong, it goes on: the web app fetches what is not there.
(() => {
    // public/sw.js's cache of code files.
    const ASSETS = "genos-assets-v1";
    const TYPES = { js: "text/javascript", css: "text/css" };
    /** For the worker to start on a slow network, and then without a word of the app. */
    const LONGEST_START_MS = 10000;
    const LONGEST_SILENCE_MS = 3000;

    const asked = new URLSearchParams(location.search).get("next") || "";
    // Only a page of the app, on this site.
    const next = asked.startsWith("/app/") ? asked : "/app/idle";
    let gone = false;
    let timer = 0;
    const go = () => {
        if (gone) return;
        gone = true;
        clearTimeout(timer);
        location.replace(next);
    };
    const wait = (ms) => {
        clearTimeout(timer);
        timer = setTimeout(go, ms);
    };
    wait(LONGEST_START_MS);

    const app = window.ReactNativeWebView;
    // Only a view that the app keeps and lets run a worker.
    if (!app || !("serviceWorker" in navigator) || !("caches" in window)) return go();

    const hex = (buffer) =>
        Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

    // A file that does not have the hash it was kept under is left to the network.
    const put = async (cache, [path, sha256, text]) => {
        const kind = /^\/assets\/[\w.-]+\.(js|css)$/.exec(path);
        if (!kind) return;
        const bytes = new TextEncoder().encode(text);
        if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== sha256) return;
        await cache.put(
            path,
            new Response(bytes, { headers: { "Content-Type": TYPES[kind[1]] } })
        );
    };

    let work = Promise.resolve();
    window.addEventListener("genos-native", (event) => {
        let message;
        try {
            message = JSON.parse(event.data);
        } catch {
            return;
        }
        if (message.type === "code") {
            wait(LONGEST_SILENCE_MS);
            work = work
                .then(async () => {
                    const cache = await caches.open(ASSETS);
                    await Promise.all(message.files.map((file) => put(cache, file)));
                })
                .catch(() => {});
        }
        if (message.type === "code-done") void work.then(go);
    });

    navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
            wait(LONGEST_SILENCE_MS);
            app.postMessage(JSON.stringify({ type: "code-wanted" }));
        })
        .catch(go);
})();
