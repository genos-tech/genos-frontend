/** The task id chip's accessible name starts with the id it shows. */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CopyableTaskIdText } from "../features/tasks/components/CopyableTaskId";
import { buildJoyTheme } from "../theme/purplePalette";

const show = (prefix?: string) =>
    render(
        <CssVarsProvider theme={buildJoyTheme("purple")}>
            <CopyableTaskIdText prefix={prefix} task={{ displayId: "GEN-42" }} />
        </CssVarsProvider>
    );

describe("CopyableTaskIdText", () => {
    it("is named by the id, then what pressing it does", () => {
        show();
        expect(screen.getByRole("button", { name: "GEN-42, Click to copy" })).toBeTruthy();
    });

    it("keeps the words shown before the id in the name", () => {
        show("Task ");
        expect(screen.getByRole("button", { name: "Task GEN-42, Click to copy" })).toBeTruthy();
    });
});
