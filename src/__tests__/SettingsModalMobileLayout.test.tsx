import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cssOf } from "./utils/cssOf";

import { SettingsModal } from "../components/layout/SettingsModal";
import { enterWebPart } from "../features/webPart/webPart";

let isMobileViewport = false;
vi.mock("../hooks/common/useIsMobile", () => ({
    useIsMobile: () => isMobileViewport,
}));

// The modal is a leaf of a large tree: auth, integrations, notifications
// and the credit/plan sections all reach for the network or a context on
// mount. Stub the boundaries — the layout under test is the tab rail, not
// what the panels fetch.
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
}));
vi.mock("../features/integrations/services/connections", () => ({
    findGoogleConnection: () => undefined,
    hasCalendarScope: () => false,
    listConnections: () => Promise.resolve([]),
}));
vi.mock("../features/integrations/services/calendar", () => ({
    listCalendars: () => Promise.resolve([]),
}));
vi.mock("../services/notifications/NotificationSettingsPanel", () => ({
    NotificationSettingsPanel: () => <div />,
}));
vi.mock("../components/layout/settings/CreditBalance", () => ({
    CreditUsageSection: () => <div />,
}));
vi.mock("../components/layout/settings/PlanUsageSection", () => ({
    PlanUsageSection: () => <div />,
}));
vi.mock("../components/layout/MentionGroupsPanel", () => ({
    MentionGroupsPanel: () => <div />,
}));
// Isolates the layout assertion from the Developer panel's network
// calls — same reason every other panel here is stubbed.
vi.mock("../components/layout/DeveloperSettingsSection", () => ({
    DeveloperSettingsSection: () => null,
}));
vi.mock("../components/layout/TeamEmojiPanel", () => ({
    TeamEmojiPanel: () => <div />,
}));

beforeEach(() => {
    isMobileViewport = false;
    localStorage.clear();
});

// The Account panel navigates to the team-picker after you leave the team
// you're in, so the tree needs a router even though the rail is what's
// under test.
const renderModal = () =>
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <SettingsModal open onClose={vi.fn()} />
            </MemoryRouter>
        </CssVarsProvider>
    );

describe("SettingsModal tab rail", () => {
    it("is a vertical sidebar on desktop", () => {
        renderModal();
        expect(screen.getByRole("tablist")).toHaveClass("MuiTabList-vertical");
    });

    it("is a horizontal strip on mobile", () => {
        // The vertical rail is `minWidth: 184` + `flexShrink: 0`, which
        // left ~120px of a 92vw dialog for the panel — narrower than the
        // 140px `minWidth` of the Selects every settings row is built
        // from, so the rows overflowed and were clipped. Flipping the
        // orientation gives the panel the dialog's full width.
        isMobileViewport = true;
        renderModal();
        // Joy omits `aria-orientation` when horizontal (it is the ARIA
        // default for a tablist), so assert on the ownerState class it
        // always emits.
        expect(screen.getByRole("tablist")).toHaveClass("MuiTabList-horizontal");
    });

    it("never lets a tab shrink or wrap its label", () => {
        // Joy's Tab root sets `flex: 'initial'` (= flex-shrink 1), and the
        // same declaration on the TabList (`& > *`) LOSES the specificity
        // tie to it — so ten tabs squeezed to ~34px each in the mobile
        // strip and their labels collided. The override has to sit on the
        // Tab's own `sx`, and it is unconditional (a no-op on the desktop
        // vertical rail, where shrink acts on the fixed-height cross axis).
        isMobileViewport = true;
        renderModal();
        for (const tab of screen.getAllByRole("tab")) {
            const style = getComputedStyle(tab);
            expect(style.flexShrink).toBe("0");
            expect(style.whiteSpace).toBe("nowrap");
        }
    });

    it("keeps tabs at their natural width on desktop too", () => {
        renderModal();
        expect(getComputedStyle(screen.getAllByRole("tab")[0]).flexShrink).toBe("0");
    });

    it("keeps every tab reachable in the mobile strip", () => {
        isMobileViewport = true;
        renderModal();
        // Nothing may be dropped on the way to a narrow layout — the
        // strip scrolls instead.
        expect(screen.getAllByRole("tab").length).toBeGreaterThanOrEqual(9);
    });

    it("wears the shared sidebar-row look: density height, accent tint, token focus ring (MIP-1127)", () => {
        renderModal();
        const tab = screen.getAllByRole("tab")[0];
        const css = cssOf(tab);
        expect(css).toContain("height: var(--g-row)");
        expect(css).toContain("border-radius: var(--g-radius-sm)");
        expect(css).toContain("var(--g-accent-subtle)");
        expect(css).toContain("outline: 2px solid var(--g-focus)");
        expect(css).not.toMatch(/gradient|rgba?\(\s*\d/);
        // The selected tab is the first one (General) on open.
        expect(tab).toHaveAttribute("aria-selected", "true");
    });
});

describe("SettingsModal frame (MIP-1126 batch 1)", () => {
    it("is a ModalFrame dialog titled Settings", () => {
        renderModal();
        const dialog = screen.getByRole("dialog");
        const title = document.getElementById(dialog.getAttribute("aria-labelledby")!)!;
        expect(title.tagName).toBe("H2");
        expect(title.textContent).toBe("Settings");
    });

    it("keeps Joy's default modal layer (above the mobile tab bar)", () => {
        renderModal();
        expect(getComputedStyle(screen.getByRole("presentation")).zIndex).toBe("1300");
    });

    it("is a phone sheet and brings no gradient, glow or own radius", () => {
        renderModal();
        const css = cssOf(screen.getByRole("dialog"));
        // A full-height sheet on a phone (MIP-2944): it covers the tab bar and keeps clear of the
        // home indicator and the keyboard itself.
        expect(css).toContain("env(safe-area-inset-bottom, 0px)");
        expect(css).not.toMatch(/gradient/i);
        expect(css.match(/box-shadow:[^;]*/g)).toEqual(["box-shadow: var(--g-shadow-lg)"]);
        expect(css).not.toContain("--Card-radius: var(--joy-radius-xl");
    });

    it("has one fixed height, within the screen, for every tab (MIP-2414)", () => {
        renderModal();
        const dialog = screen.getByRole("dialog");
        const css = cssOf(dialog);
        // `height`, not only `max-height`: a short tab must not shrink the card.
        expect(css).toMatch(/[{;]\s*height: min\(760px, calc\(100dvh/);
        // On a phone it is the whole screen.
        expect(css).toMatch(/[{;]\s*height: 100dvh/);
        const before = dialog.className;
        for (const tab of screen.getAllByRole("tab").slice(0, 3)) fireEvent.click(tab);
        expect(screen.getByRole("dialog").className).toBe(before);
    });

    it("does not leak a click inside to the component that opened it", () => {
        const onClick = vi.fn();
        render(
            <CssVarsProvider>
                <MemoryRouter>
                    <div onClick={onClick}>
                        <SettingsModal open onClose={vi.fn()} />
                    </div>
                </MemoryRouter>
            </CssVarsProvider>
        );
        fireEvent.click(screen.getAllByRole("tab")[0]);
        expect(onClick).not.toHaveBeenCalled();
    });
});

describe("SettingsModal scrolling (MIP-3120)", () => {
    it("scrolls only the panel; the frame body and the tab rail stay still", () => {
        renderModal();
        const panel = document.querySelector('[data-guide-id="general"]') as HTMLElement;
        const panelCss = cssOf(panel);
        expect(panelCss).toContain("overflow-y: auto");
        expect(panelCss).toContain("min-height: 0");
        // The frame's body no longer scrolls (fillBody), so the rail cannot move with the panel.
        const body = screen.getByRole("tablist").parentElement!.parentElement!.parentElement!;
        expect(cssOf(body)).toContain("overflow: hidden");
        expect(cssOf(body)).not.toContain("overflow-y: auto");
        expect(cssOf(screen.getByRole("tablist"))).not.toMatch(/overflow-y: auto/);
    });
});

describe("Settings as a screen of the phone app (MIP-3500)", () => {
    const tabs = () => screen.getAllByRole("tab").map((tab) => tab.textContent);
    afterEach(() => {
        sessionStorage.clear();
        delete window.ReactNativeWebView;
        delete document.documentElement.dataset.webPart;
    });

    it("has no plans, and nothing that the phone or the app decides", () => {
        window.ReactNativeWebView = { postMessage: vi.fn() };
        enterWebPart("screen");
        renderModal();
        expect(tabs()).toEqual([
            "AI apps",
            "AI credit usage",
            "Genos",
            "Tasks",
            "Notifications",
            "Mention groups",
            "Custom emoji",
            "Security",
            "Account",
            "Developer",
        ]);
        expect(screen.getByRole("tab", { name: "Genos" })).toHaveAttribute(
            "aria-selected",
            "true"
        );
        expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
        // The web view forgets the answer and analytics is off there (MIP-3829): no switch,
        // which sits in the General tab, on any tab.
        for (const tab of screen.getAllByRole("tab")) {
            fireEvent.click(tab);
            expect(screen.queryByRole("switch", { name: "Share usage data" })).toBeNull();
        }
    });

    it("keeps every tab and its close button in a browser", () => {
        renderModal();
        expect(tabs()).toEqual(expect.arrayContaining(["General", "Chat"]));
        expect(tabs().length).toBeGreaterThan(10);
        expect(screen.getByRole("button", { name: "Close" })).toBeVisible();
        expect(screen.getByRole("switch", { name: "Share usage data" })).toBeInTheDocument();
    });
});
