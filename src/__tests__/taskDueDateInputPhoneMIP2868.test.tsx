/**
 * The TBD button beside Due date (MIP-2868): on a phone it was pushed past the card edge ("T…",
 * and "未定" on two lines). The date input may shrink, the button keeps its whole word. Layout
 * itself needs a real browser (the screenshots in the task); this pins the rules that do it.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TaskDueDateInput } from "../features/tasks/components/contents/base/sub/TaskDueDateInput";
import type { TaskProps } from "../types/tasks";

afterEach(cleanup);

describe("TaskDueDateInput on a narrow card (MIP-2868)", () => {
    it("lets the date shrink and keeps the TBD button whole", () => {
        const { container } = render(
            <CssVarsProvider>
                <TaskDueDateInput
                    setTaskContent={() => {}}
                    taskContent={{ dueDate: "2026-12-16" } as TaskProps}
                />
            </CssVarsProvider>
        );
        const button = screen.getByText("TBD").closest("a,button") as HTMLElement;
        const buttonStyle = getComputedStyle(button);
        expect(buttonStyle.whiteSpace).toBe("nowrap");
        expect(buttonStyle.flexShrink).toBe("0");

        const dateWrapper = container.querySelector('input[type="date"]')!.parentElement!;
        expect(getComputedStyle(dateWrapper).minWidth).toBe("0px");
    });
});
