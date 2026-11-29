/**
 * A team-internal or test account sends no analytics (MIP-2653): the real `analytics` wrapper
 * with posthog-js replaced by a recorder, asserted at the edge (what reaches posthog).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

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

/** A fresh page: new modules over the same browser storage. */
const load = async () => {
    vi.resetModules();
    const { analytics } = await import("../services/analytics");
    const store = await import("../services/privateProfileStore");
    return { analytics, noteAccountMark: store.noteAccountMark };
};

const sendBoth = (analytics: Awaited<ReturnType<typeof load>>["analytics"]) => {
    analytics.capture("$pageview", { path: "/tasks" });
    analytics.identify("user-1", { teamId: "team-1", role: "member" });
};

const beforeSend = () => posthog.init.mock.calls[0][1].before_send as (e: unknown) => unknown;

beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
        "genos-marketing-consent:v1",
        JSON.stringify({ choice: "accepted", v: 1 })
    );
    vi.clearAllMocks();
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    vi.stubEnv("VITE_POSTHOG_HOST", "https://eu.i.posthog.com");
});

describe("an account that is not marked", () => {
    it("is captured and identified", async () => {
        const { analytics, noteAccountMark } = await load();
        analytics.init();
        noteAccountMark({ is_internal: false });
        sendBoth(analytics);
        await analytics.whenReady();
        expect(posthog.capture).toHaveBeenCalledTimes(1);
        expect(posthog.identify).toHaveBeenCalledTimes(1);
        expect(analytics.isEnabled()).toBe(true);
    });

    it("keeps what it had when a response has no field", async () => {
        const { analytics, noteAccountMark } = await load();
        noteAccountMark({ is_internal: true });
        noteAccountMark({});
        analytics.init();
        sendBoth(analytics);
        expect(posthog.init).not.toHaveBeenCalled();
    });
});

describe("a marked account", () => {
    it("never starts the library after the browser has learnt the mark", async () => {
        const first = await load();
        first.noteAccountMark({ is_internal: true });

        // A reload: before any profile has been fetched again.
        const { analytics } = await load();
        analytics.init();
        analytics.startWithConsent();
        analytics.setEnabled(true);
        sendBoth(analytics);
        await analytics.whenReady();

        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();
        expect(analytics.isEnabled()).toBe(false);
        expect(analytics.isActive()).toBe(false);
    });

    it("drops what was queued while the library was loading", async () => {
        const { analytics, noteAccountMark } = await load();
        analytics.init();
        sendBoth(analytics);
        noteAccountMark({ is_internal: true });
        await analytics.whenReady();
        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();

        // Unmarked again: it starts then.
        noteAccountMark({ is_internal: false });
        sendBoth(analytics);
        await analytics.whenReady();
        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(posthog.capture).toHaveBeenCalledTimes(1);
    });

    it("stops a library that was already running, its own events too", async () => {
        const { analytics, noteAccountMark } = await load();
        analytics.init();
        await analytics.whenReady();
        const event = { event: "$web_vitals", properties: {} };
        expect(beforeSend()(event)).not.toBeNull();

        noteAccountMark({ is_internal: true });
        sendBoth(analytics);

        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();
        expect(beforeSend()(event)).toBeNull();
    });

    it("gives way to the next account that signs in", async () => {
        const first = await load();
        first.noteAccountMark({ is_internal: true });

        const { analytics, noteAccountMark } = await load();
        analytics.init();
        // A sign-in as another user wipes this browser's per-user keys first.
        localStorage.removeItem("genos-analytics-internal:v1");
        noteAccountMark({ is_internal: false });
        sendBoth(analytics);
        await analytics.whenReady();

        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(posthog.capture).toHaveBeenCalledTimes(1);
        expect(posthog.identify).toHaveBeenCalledTimes(1);
    });

    it("does not start analytics for someone who never accepted, once unmarked", async () => {
        localStorage.removeItem("genos-marketing-consent:v1");
        const { analytics, noteAccountMark } = await load();
        noteAccountMark({ is_internal: true });
        analytics.init();
        noteAccountMark({ is_internal: false });
        sendBoth(analytics);
        await analytics.whenReady();
        expect(posthog.init).not.toHaveBeenCalled();
    });
});
