/**
 * The Runway's key and the plain switch (MIP-3179): one entry for every mark on screen, the
 * finish flag on the column names only. Colours and the line's look are checked in a browser.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { TaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import type { TaskGraph } from "../features/tasks/diagram/types";
import { computeSchedule } from "../features/tasks/diagram/utils/computeSchedule";
import RunwayView from "../features/tasks/diagram/views/RunwayView";
import { SpareKey, type SpareMark } from "../features/tasks/diagram/views/SpareKey";
import { buildJoyTheme } from "../theme/purplePalette";
import type { TaskTableProps } from "../types/tasks";

vi.mock("react-virtuoso", () => ({
    Virtuoso: ({
        data,
        itemContent,
    }: {
        data: unknown[];
        itemContent: (i: number, d: unknown) => React.ReactNode;
    }) => (
        <div>
            {data.map((d, i) => (
                <div key={i}>{itemContent(i, d)}</div>
            ))}
        </div>
    ),
}));
vi.mock("../features/tasks/components/card", async (orig) => ({
    ...(await orig<object>()),
    AssigneeAvatar: () => <span data-testid="avatar" />,
}));

const themed = (node: React.ReactNode) =>
    render(<CssVarsProvider theme={buildJoyTheme("purple")}>{node}</CssVarsProvider>);

const key = (marks: SpareMark[]) =>
    themed(
        <SpareKey
            line={{ label: "Due date", tip: "line" }}
            marks={marks}
            overTip="over"
            rtl={false}
            spareTip="spare"
        />
    );
const words = () => [...screen.getByTestId("runway-key").children].map((c) => c.textContent);

describe("the key of the days-over bars", () => {
    it("names only the marks on screen, and the line always", () => {
        key([{ spare: 0, estimated: false }]);
        expect(words()).toEqual(["Due date"]);
    });

    it("names days over, spare days, estimates and the line", () => {
        key([
            { spare: -2, estimated: false },
            { spare: 3, estimated: true },
        ]);
        expect(words()).toEqual(["Days over", "Spare days", "Estimated", "Due date"]);
    });

    it("is under the Runway's list, with the flag on the column names only", () => {
        const task = (t: Partial<Omit<TaskTableProps, "id">> & { id: number }) =>
            ({
                title: `Task ${t.id}`,
                status: "Open",
                effortLevel: "Minimal",
                dueDate: null,
                startDate: null,
                isMilestone: false,
                ...t,
                id: String(t.id),
            }) as unknown as TaskTableProps;
        const graph: TaskGraph = {
            rootTaskId: 1,
            tasks: [
                task({ id: 1, isMilestone: true, dueDate: "2026-12-07" }),
                task({ id: 2, parentTaskId: "1" as never, dueDate: "2026-12-02" }),
            ],
            externalTasks: [],
            dependencyEdges: [],
        };
        const data = { graph, error: null, setError: vi.fn() } as unknown as TaskGraphData;
        themed(
            <RunwayView
                data={data}
                hideClosed={false}
                schedule={computeSchedule(graph, "2026-12-07")}
            />
        );
        expect(within(screen.getByTestId("runway-key")).getByText("Days over")).toBeTruthy();
        const row = document.querySelector('[data-runway-row="2"]')!;
        expect(row.querySelector("[data-finish-cap]")).toBeNull();
        expect(
            document.querySelectorAll('[role="listitem"]:not([data-runway-row]) [data-finish-cap]')
                .length
        ).toBe(1);
    });
});
