/**
 * MIP-3542: on a phone the consent banner takes its own room. It publishes its height as
 * `--app-consent-h` and the full-height screens end above it. jsdom has no layout, so the height is stubbed and the
 * screens are checked by their rules; the real layout was checked with screenshots.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnalyticsConsentPrompt } from "../components/layout/AnalyticsConsentPrompt";
import { LayoutStyles } from "../components/ui/styles/commonStyle";

vi.mock("posthog-js", () => ({
    default: {
        init: vi.fn(),
        capture: vi.fn(),
        reset: vi.fn(),
        unregister: vi.fn(),
        opt_in_capturing: vi.fn(),
        opt_out_capturing: vi.fn(),
    },
}));

const source = (rel: string) => readFileSync(resolve(__dirname, "..", rel), "utf8");
const room = () => document.documentElement.style.getPropertyValue("--app-consent-h");

describe("the consent banner takes its own room on a phone", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://eu.i.posthog.com");
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(224);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
    });

    it("publishes its height and the gap below it while unanswered", () => {
        render(<AnalyticsConsentPrompt />);
        expect(room()).toBe("232px");
    });

    it.each(["Accept", "Reject"])("gives the room back after %s", async (name) => {
        render(<AnalyticsConsentPrompt />);
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name }));
        });
        expect(screen.queryByRole("region")).toBeNull();
        expect(room()).toBe("");
    });

    it("leaves the top of the Genos page reachable when the room is short", () => {
        const genos = source("features/genos/GenosHome.tsx");
        expect(genos).toContain('{ xs: "safe center", md: "center" }');
        expect(genos).toContain('{ xs: "auto", md: "visible" }');
    });

    it("is reserved by the service screens, the v3 chat and the Genos page", () => {
        const screenInset = "var(--app-screen-bottom-inset, 60px)";
        expect(LayoutStyles.outerWrapper.height.xs).toContain(screenInset);
        expect(LayoutStyles.outerWrapper.minHeight.xs).toContain(screenInset);
        expect(source("features/channel/V3ChatShell.tsx")).toContain(screenInset);
        expect(source("features/genos/GenosHome.tsx")).toContain("var(--app-consent-h, 0px)");
        // The banner lies on the tab bar; the keyboard covers both, so it is the larger of
        // the two that is kept free, not their sum.
        expect(source("index.css")).toMatch(
            /--app-screen-bottom-inset:\s*max\(\s*var\(--BottomTabBar-height\) \+ var\(--app-consent-h, 0px\),\s*var\(--keyboard-inset\)\s*\)/
        );
    });
});
