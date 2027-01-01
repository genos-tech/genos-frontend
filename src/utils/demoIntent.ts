/**
 * One click on "Try the demo" (MIP-3256).
 *
 * The press marks both the link (`?demo=1`) and this tab (sessionStorage), and the sign-in page
 * starts the demo only when it finds both, once. The address alone does nothing, so a crawler, a
 * pasted link or a reload creates no demo account: somebody has to press the button.
 */
const KEY = "genos-demo-intent";
const PARAM = "demo";
// A press is followed by the sign-in page within seconds. An older mark was never used (the
// visitor turned out to be signed in, or left before the page loaded) and starts nothing.
const FRESH_MS = 60_000;

const isFresh = (): boolean => {
    try {
        return Date.now() - Number(sessionStorage.getItem(KEY)) < FRESH_MS;
    } catch {
        return false;
    }
};

export const armDemoLink = (link: HTMLAnchorElement): void => {
    try {
        sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
        return; // Storage blocked: the sign-in page and its demo button, as before.
    }
    const url = new URL(link.href);
    url.searchParams.set(PARAM, "1");
    link.href = url.toString();
};

export const hasDemoIntent = (): boolean =>
    new URLSearchParams(window.location.search).get(PARAM) === "1" && isFresh();

/** True once per press: forgets the mark and takes `demo` out of the address. */
export const takeDemoIntent = (): boolean => {
    if (!hasDemoIntent()) return false;
    sessionStorage.removeItem(KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url);
    return true;
};

/** The press of a button inside the app (MIP-4187): the sign-in address that starts the demo.
 *  Call it after signing out, then go there. */
export const armDemoSignInPath = (): string => {
    try {
        sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
        return "/signin"; // Storage blocked: the sign-in page and its demo button.
    }
    return `/signin?${PARAM}=1`;
};
