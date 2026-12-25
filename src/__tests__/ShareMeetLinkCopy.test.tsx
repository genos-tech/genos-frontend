import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ModalShareMeetLink } from "../features/chat/components/modals/ModalShareMeetLink";

describe("share Meet link modal: copy button", () => {
    afterEach(() => {
        Reflect.deleteProperty(navigator, "clipboard");
    });

    it("copies the link and shows feedback on the button", async () => {
        const writeText = vi.fn(async () => undefined);
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
        });
        render(
            <CssVarsProvider>
                <ModalShareMeetLink
                    link="https://meet.google.com/abc-defg-hij"
                    open
                    onCancel={vi.fn()}
                    onShare={vi.fn()}
                />
            </CssVarsProvider>
        );
        const button = screen.getByRole("button", { name: "Copy Meet link" });
        // The feedback lasts a moment, so it is read as soon as the copy settles: no pointer
        // (no tooltip with the same words) and no waiting in between.
        await act(async () => {
            fireEvent.click(button);
        });

        expect(writeText).toHaveBeenCalledWith("https://meet.google.com/abc-defg-hij");
        expect(screen.getByRole("status").textContent).toBe("Copied!");
    }, 60_000);
});
