/**
 * The keys of a huddle in Settings -> Shortcuts. They are display-only registry entries
 * (`features/huddle/callKeys.ts` is the code), listed where huddles are switched on.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KeyboardShortcutsSection } from "../components/layout/settings/KeyboardShortcutsSection";
import { CAMERA_SHORTCUT, MIC_SHORTCUT } from "../features/huddle/callKeys";
import { I18nProvider } from "../i18n";
import { shortcutParts } from "../shortcuts";

let on = true;
vi.mock("../features/huddle/liveHuddles", async (original) => ({
    ...(await original<typeof import("../features/huddle/liveHuddles")>()),
    useHuddlesOn: () => on,
}));

const view = () =>
    render(
        <CssVarsProvider>
            <I18nProvider>
                <KeyboardShortcutsSection />
            </I18nProvider>
        </CssVarsProvider>
    );

beforeEach(() => {
    on = true;
    localStorage.clear();
});
afterEach(cleanup);

describe("the huddle's keys", () => {
    it("are listed in their own group", async () => {
        const { getByTestId } = view();
        await act(async () => {});
        const group = within(getByTestId("shortcut-group-huddle"));
        expect(group.getByText("Huddles")).toBeTruthy();
        expect(
            group.getByText("Hold to talk while muted (call window and mini window)")
        ).toBeTruthy();
        expect(group.getByText("Mute or unmute your microphone")).toBeTruthy();
        expect(group.getByText("Turn your camera on or off")).toBeTruthy();
    });

    it("print the keys the call listens for", () => {
        expect(shortcutParts("huddle.talk")).toEqual(["Space"]);
        expect(shortcutParts("huddle.microphone").join("+")).toBe(MIC_SHORTCUT);
        expect(shortcutParts("huddle.camera").join("+")).toBe(CAMERA_SHORTCUT);
    });

    it("are not listed where huddles are off", () => {
        on = false;
        const { queryByTestId } = view();
        expect(queryByTestId("shortcut-group-huddle")).toBeNull();
        expect(queryByTestId("shortcut-group-global")).not.toBeNull();
    });
});
