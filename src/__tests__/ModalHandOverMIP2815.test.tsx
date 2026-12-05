import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hasStandIn } from "../components/ui/modal/dialogStandIns";
import { ModalFrame } from "../components/ui/modal/ModalFrame";
import { ModalLoadingFallback } from "../components/ui/modal/ModalLoadingFallback";

const dialog = (ready: boolean, open = true) => (
    <CssVarsProvider>
        {ready ? (
            <ModalFrame open={open} title="Real" zIndex={1300} onClose={() => {}}>
                body
            </ModalFrame>
        ) : (
            <ModalLoadingFallback zIndex={1300} onClose={() => {}} />
        )}
    </CssVarsProvider>
);
const animation = () => getComputedStyle(screen.getByRole("dialog")).animation;

describe("a dialog replacing its loading frame (MIP-2815)", () => {
    afterEach(() => vi.useRealTimers());

    it("does not play the enter animation, and a later open does", () => {
        vi.useFakeTimers();
        const view = render(dialog(false));
        act(() => void vi.advanceTimersByTime(200));
        expect(hasStandIn(1300)).toBe(true);

        view.rerender(dialog(true));
        expect(hasStandIn(1300)).toBe(false);
        expect(animation()).toBe("none");

        view.rerender(dialog(true, false));
        view.rerender(dialog(true, true));
        expect(animation()).not.toBe("none");
    });

    it("keeps the fade-in when no frame stood in", () => {
        render(dialog(true));
        expect(animation()).not.toBe("none");
    });
});
