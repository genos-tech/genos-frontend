/**
 * The phone app's web view keeps no storage from one opening to the next, so the analytics
 * question came back every time (MIP-3829). Inside the app nothing is asked, analytics stays off,
 * and Settings shows no switch for it. A browser, and another company's web view, are unchanged.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Each test re-imports the Settings tree after `vi.resetModules()` (see AppAnalyticsConsent).
vi.setConfig({ testTimeout: 30_000 });

const posthog = vi.hoisted(() => ({
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    unregister: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: posthog }));

const CONSENT_KEY = "genos-marketing-consent:v1";

let current: { cleanup: () => void } | null = null;
const load = async () => {
    vi.resetModules();
    const rtl = await import("@testing-library/react");
    current = rtl;
    return {
        ...rtl,
        analytics: (await import("../services/analytics")).analytics,
        consent: await import("../services/marketingConsent"),
        gate: await import("../components/analyticsRouteGateHelpers"),
        webPart: await import("../features/webPart/webPart"),
        Prompt: (await import("../components/layout/AnalyticsConsentPrompt"))
            .AnalyticsConsentPrompt,
    };
};
type Loaded = Awaited<ReturnType<typeof load>>;

const inTheApp = () => {
    window.ReactNativeWebView = { postMessage: vi.fn() };
};
const accepted = () =>
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "accepted", v: 2 }));
const question = (m: Loaded) => m.screen.queryByRole("region", { name: "Analytics consent" });

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    vi.stubEnv("VITE_POSTHOG_HOST", "https://eu.i.posthog.com");
});

afterEach(() => {
    current?.cleanup();
    delete window.ReactNativeWebView;
    window.history.replaceState(null, "", "/");
});

/** The two moments of a web part: the entry address, and the page it goes on to. */
const MOMENTS: [string, (m: Loaded) => void][] = [
    [
        "on the entry address, before the entry has run",
        () => window.history.replaceState(null, "", "/app/workspace/notes/my/12"),
    ],
    [
        "on the page the entry went on to",
        (m) => {
            window.history.replaceState(null, "", "/workspace/notes/my/12");
            m.webPart.enterWebPart("screen");
        },
    ],
];

describe.each(MOMENTS)("in the phone app, %s", (_name, arrive) => {
    beforeEach(inTheApp);

    it("asks nothing", async () => {
        const m = await load();
        arrive(m);
        m.render(<m.Prompt />);
        expect(question(m)).toBeNull();
    });

    it("starts nothing, also where 'Accept' is already stored", async () => {
        accepted();
        const m = await load();
        arrive(m);

        m.gate.startAnalyticsOutsideMarketing(window.location.pathname);
        m.analytics.init();
        m.analytics.startWithConsent();
        m.analytics.setEnabled(true);
        m.analytics.setInternalAccount(true);
        m.analytics.setInternalAccount(false);
        m.consent.chooseConsent("accepted", "app");
        m.analytics.capture("task_created");
        await m.analytics.whenReady();

        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(m.analytics.isActive()).toBe(false);
        // What the page-timing recorder asks before it sends anything.
        expect(m.analytics.isEnabled()).toBe(false);
    });
});

describe.each([
    ["a browser", () => {}],
    ["another company's web view", inTheApp],
])("in %s, as before", (_name, open) => {
    beforeEach(() => {
        open();
        window.history.replaceState(null, "", "/workspace/notes/my/12");
    });

    it("asks once", async () => {
        const m = await load();
        m.render(<m.Prompt />);
        expect(question(m)).not.toBeNull();
    });

    it("starts analytics for someone who accepted", async () => {
        accepted();
        const m = await load();
        m.gate.startAnalyticsOutsideMarketing(window.location.pathname);
        await m.analytics.whenReady();
        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(m.analytics.isEnabled()).toBe(true);
    });
});
