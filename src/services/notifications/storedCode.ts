// The page's end of the stored-code cleanup in `public/sw.js`: it says which build it runs, and
// asks once per page load for the files no build in use names to be dropped.

/** Well after the start, so the question never competes with it. */
const ASK_AFTER_MS = 30_000;

export const startStoredCodeCleanup = (): void => {
    const build = document.querySelector<HTMLMetaElement>('meta[name="genos-build"]')?.content;
    if (!build || !("serviceWorker" in navigator) || !window.isSecureContext) return;

    navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
        if (event.data?.type === "which-build") event.ports[0]?.postMessage({ build });
    });
    setTimeout(() => {
        navigator.serviceWorker.ready
            .then((registration) =>
                registration.active?.postMessage({ type: "drop-unused-code", build })
            )
            .catch(() => {});
    }, ASK_AFTER_MS);
};
