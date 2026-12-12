/**
 * `viewportPadding` adds to Joy's popper modifiers. When it replaced them, a
 * padded tooltip lost its arrow placement and its 10px gap (MIP-3139).
 *
 * jsdom has no layout (every rect is zero), so this checks that the two
 * modifiers still ran, not where the popup lands.
 */

import { CssVarsProvider } from "@mui/joy";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AppTooltip } from "../components/ui/AppTooltip";

afterEach(cleanup);

describe.each([
    ["without viewportPadding", undefined],
    ["with viewportPadding", 12],
])("AppTooltip %s", (_name, viewportPadding) => {
    it("keeps Joy's arrow placement and gap", async () => {
        render(
            <CssVarsProvider>
                <AppTooltip open title="Tip" viewportPadding={viewportPadding}>
                    <button type="button">x</button>
                </AppTooltip>
            </CssVarsProvider>
        );
        const popup = screen.getByRole("tooltip");
        const arrow = popup.querySelector<HTMLElement>(".MuiTooltip-arrow")!;
        // The arrow modifier is what positions the arrow element.
        await waitFor(() => expect(arrow.style.position).toBe("absolute"));
        // The offset modifier: 10px above the trigger.
        expect(popup.style.transform).toBe("translate(0px, -10px)");
    });
});
