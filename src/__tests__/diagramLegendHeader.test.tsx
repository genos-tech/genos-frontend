/** The graph legend's header is one button: it says whether the legend is open. */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DiagramLegend } from "../features/tasks/diagram/components/DiagramLegend";
import { buildJoyTheme } from "../theme/purplePalette";

vi.mock("@xyflow/react", () => ({
    Panel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe("DiagramLegend header", () => {
    it("is the only button, and states open or closed", () => {
        render(
            <CssVarsProvider theme={buildJoyTheme("purple")}>
                <DiagramLegend />
            </CssVarsProvider>
        );
        const header = screen.getByRole("button");
        expect(header.getAttribute("aria-expanded")).toBe("true");
        fireEvent.click(header);
        expect(header.getAttribute("aria-expanded")).toBe("false");
    });
});
