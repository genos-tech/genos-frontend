/** In the desktop app on a Mac. A browser, and the app on Windows or Linux, answers false. */
export const inMacApp = (): boolean =>
    !!window.genosDesktop && /Macintosh/.test(navigator.userAgent);
