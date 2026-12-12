/** MIP-3174: on a phone the graph legend starts closed, so it does not lie over the cards. */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DiagramLegend } from "../features/tasks/diagram/components/DiagramLegend";
import { buildJoyTheme } from "../theme/purplePalette";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => true }));
vi.mock("@xyflow/react", () => ({
    Panel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe("graph legend on a phone", () => {
    it("starts closed and opens on a tap", () => {
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <DiagramLegend />
            </CssVarsProvider>
        );
        const header = screen.getByRole("button");
        expect(header.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(header);
        expect(header.getAttribute("aria-expanded")).toBe("true");
    });
});
