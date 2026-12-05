/** MIP-2777: a dialog whose code is still downloading shows its frame, not nothing. */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LazySettingsModal } from "../components/layout/LazySettingsModal";
import { LazyCalendarModal } from "../features/calendar/components/LazyCalendarModal";
import { LazySpotlightSettingsModal } from "../features/spotlight/LazySpotlightSettingsModal";
import { isPending } from "../services/pending/pendingStore";

// Modules that never finish loading: the download that has not arrived yet.
vi.mock("../components/layout/SettingsModal", () => new Promise(() => {}));
vi.mock("../features/calendar/components/CalendarModal", () => new Promise(() => {}));
vi.mock("../features/spotlight/SpotlightSettingsModal", () => new Promise(() => {}));

const CASES = [
    ["settings", LazySettingsModal],
    ["calendar", LazyCalendarModal],
    ["spotlight settings", LazySpotlightSettingsModal],
] as const;

describe.each(CASES)("%s while its code downloads", (_name, Dialog) => {
    const Any = Dialog as (props: { open: boolean; onClose: () => void }) => React.ReactNode;

    it("stands in after a moment, closes with Esc, and is gone once closed", async () => {
        const onClose = vi.fn();
        const view = (open: boolean) => (
            <CssVarsProvider>
                <Any open={open} onClose={onClose} />
            </CssVarsProvider>
        );
        const { rerender, unmount } = render(view(true));

        expect(screen.queryByRole("dialog")).toBeNull();
        const dialog = await screen.findByRole("dialog");
        expect(isPending()).toBe(true);
        fireEvent.keyDown(dialog, { key: "Escape" });
        expect(onClose).toHaveBeenCalled();

        rerender(view(false));
        expect(screen.queryByRole("dialog")).toBeNull();
        unmount();
        expect(isPending()).toBe(false);
    });
});
