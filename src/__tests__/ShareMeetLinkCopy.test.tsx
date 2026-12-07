import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ModalShareMeetLink } from "../features/chat/components/modals/ModalShareMeetLink";

describe("share Meet link modal: copy button", () => {
    it("copies the link and shows feedback on the button", async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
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
        await user.click(screen.getByRole("button", { name: "Copy Meet link" }));
        expect(writeText).toHaveBeenCalledWith("https://meet.google.com/abc-defg-hij");
        expect(await screen.findByText("Copied!")).toBeInTheDocument();
    });
});
