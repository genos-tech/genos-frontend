import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CopyIconButton } from "../components/ui/CopyIconButton";

const setClipboard = (writeText: unknown) =>
    Object.defineProperty(navigator, "clipboard", {
        value: writeText ? { writeText } : undefined,
        configurable: true,
    });

const renderButton = (onParentClick = vi.fn()) =>
    render(
        <CssVarsProvider>
            <div onClick={onParentClick} role="presentation">
                <CopyIconButton thing="Team ID" value="team-123" />
            </div>
        </CssVarsProvider>
    );

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("CopyIconButton", () => {
    it("names the button 'Copy <thing>' and copies the value", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        setClipboard(writeText);
        renderButton();
        const button = screen.getByRole("button", { name: "Copy Team ID" });
        await act(async () => {
            fireEvent.click(button);
        });
        expect(writeText).toHaveBeenCalledWith("team-123");
    });

    it("shows visible 'Copied' feedback, then goes back after about 1.5 s", async () => {
        setClipboard(vi.fn().mockResolvedValue(undefined));
        renderButton();
        await act(async () => {
            fireEvent.click(screen.getByRole("button"));
        });
        expect(screen.getByRole("status").textContent).toBe("Copied!");
        expect(document.querySelector('[data-testid="CheckRoundedIcon"]')).toBeTruthy();
        await act(async () => {
            vi.advanceTimersByTime(1600);
        });
        expect(screen.getByRole("status").textContent).toBe("");
        expect(document.querySelector('[data-testid="ContentCopyRoundedIcon"]')).toBeTruthy();
    });

    it("says so when the clipboard is missing or refuses", async () => {
        setClipboard(undefined);
        renderButton();
        await act(async () => {
            fireEvent.click(screen.getByRole("button"));
        });
        expect(screen.getByRole("status").textContent).toMatch(/Could not copy/);
    });

    it("does not trigger a clickable row around it", async () => {
        setClipboard(vi.fn().mockResolvedValue(undefined));
        const parent = vi.fn();
        renderButton(parent);
        await act(async () => {
            fireEvent.click(screen.getByRole("button"));
        });
        expect(parent).not.toHaveBeenCalled();
    });
});
