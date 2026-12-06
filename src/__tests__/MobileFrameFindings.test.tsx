/**
 * Mobile audit findings F2, F1 and D2 (MIP-2866, MIP-2870): the Dark mode switches save the
 * theme preference; the install banner is one slim line, is remembered for 30 days and stays
 * away from open chats and notes.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ColorSchemeToggle } from "../components/layout/colorSchemeToggle";
import { FirstScreenPrompt } from "../components/layout/FirstScreenPrompt";
import { ThemePreferenceContext } from "../hooks/common/themePreferenceContext";
import {
    DISMISS_DAYS,
    isDismissed,
    isInstallBannerQuietRoute,
    markDismissed,
} from "../hooks/common/useInstallBannerEligible";
import { I18nProvider } from "../i18n";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => true }));
vi.mock("../hooks/common/useInstallPrompt", () => ({
    useInstallPrompt: () => ({ canPrompt: true, promptInstall: async () => false }),
    isIOSDevice: () => false,
    isStandaloneDisplay: () => false,
}));

describe("F2: the Dark mode switch saves the preference", () => {
    it("calls setPreference, not only Joy's setMode", () => {
        const setPreference = vi.fn();
        render(
            <CssVarsProvider defaultMode="light">
                <I18nProvider>
                    <ThemePreferenceContext.Provider
                        value={{ preference: "light", setPreference }}
                    >
                        <ColorSchemeToggle />
                    </ThemePreferenceContext.Provider>
                </I18nProvider>
            </CssVarsProvider>
        );
        fireEvent.click(screen.getByRole("button"));
        expect(setPreference).toHaveBeenCalledWith("dark");
    });
});

describe("F1: install banner", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("genos:visitCount", "3");
    });

    it("is remembered for 30 days, then asks again", () => {
        const t0 = 1_000_000_000_000;
        expect(isDismissed(t0)).toBe(false);
        markDismissed(t0);
        expect(isDismissed(t0 + 29 * 86_400_000)).toBe(true);
        expect(isDismissed(t0 + DISMISS_DAYS * 86_400_000 + 1)).toBe(false);
    });

    it("keeps the old 'dismissed for good' value dismissed for 30 days from today", () => {
        localStorage.setItem("pwa:installBannerDismissed", "1");
        expect(isDismissed()).toBe(true);
    });

    it("stays away from an open chat or thread and from a note, not from lists", () => {
        expect(isInstallBannerQuietRoute("/workspace/chat/dm/abc")).toBe(true);
        expect(isInstallBannerQuietRoute("/workspace/chat/group/abc/thread/9")).toBe(true);
        expect(isInstallBannerQuietRoute("/workspace/notes/task/project/1/task/2/note/3")).toBe(
            true
        );
        expect(isInstallBannerQuietRoute("/workspace/notes/personal/7")).toBe(true);
        expect(isInstallBannerQuietRoute("/workspace/chat")).toBe(false);
        expect(isInstallBannerQuietRoute("/workspace/notes")).toBe(false);
        expect(isInstallBannerQuietRoute("/workspace/notes/folder/4")).toBe(false);
        expect(isInstallBannerQuietRoute("/workspace/tasks/project/1")).toBe(false);
        expect(isInstallBannerQuietRoute("/workspace/genos")).toBe(false);
    });

    const renderAt = (path: string) =>
        render(
            <CssVarsProvider>
                <I18nProvider>
                    <MemoryRouter initialEntries={[path]}>
                        <FirstScreenPrompt
                            permission="default"
                            requestPermission={async () => "denied"}
                            masterEnabled
                        />
                    </MemoryRouter>
                </I18nProvider>
            </CssVarsProvider>
        );

    it("is one slim line (title, Install, close; no long body) on a list page", () => {
        renderAt("/workspace/tasks/project/1");
        expect(screen.getByText(en.services.pwaInstall.title)).toBeTruthy();
        expect(screen.queryByText(en.services.pwaInstall.body)).toBeNull();
        expect(screen.getByRole("button", { name: en.services.pwaInstall.install })).toBeTruthy();
        expect(screen.getByRole("button", { name: en.common.actions.close })).toBeTruthy();
    });

    it("is not shown over an open chat", () => {
        renderAt("/workspace/chat/dm/abc");
        expect(screen.queryByText(en.services.pwaInstall.title)).toBeNull();
    });

    it("dismissing writes a timestamp", () => {
        renderAt("/workspace/genos");
        fireEvent.click(screen.getByRole("button", { name: en.common.actions.close }));
        expect(Number(localStorage.getItem("pwa:installBannerDismissed"))).toBeGreaterThan(1000);
    });
});

describe("F1: room for the Genos button at the end of scroll areas", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

    it("the chat message list ends with the clearance footer", () => {
        expect(read("features/chat/components/shared/MessageListRenderer.tsx")).toContain(
            "components={FAB_CLEARANCE_COMPONENTS}"
        );
    });

    it("note and task body editors keep the clearance below the text on a phone", () => {
        const css = read("App.css");
        expect(css.match(/calc\(20px \+ var\(--fab-clearance, 0px\)\)/g)?.length).toBe(2);
    });
});
