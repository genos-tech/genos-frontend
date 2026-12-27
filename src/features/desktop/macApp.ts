/** In the desktop app on a Mac. A browser, and the app on Windows or Linux, answers false. */
export const inMacApp = (): boolean =>
    !!window.genosDesktop && /Macintosh/.test(navigator.userAgent);

/** In a Mac app that has no passkey sheet: a request there never ends. */
export const macAppWithoutPasskeys = (): boolean =>
    inMacApp() && window.genosDesktop?.passkeys !== true;
