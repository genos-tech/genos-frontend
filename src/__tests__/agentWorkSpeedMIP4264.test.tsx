/**
 * MIP-4264: the "Agent work" tab holds up to 250 rows and reads them again every minute. A row or
 * a question card that says the same as before is not drawn again.
 */
import type { ReactNode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BoardRow } from "../features/inbox/agentWork/agentBoard";
import { AgentWorkRow } from "../features/inbox/agentWork/AgentWorkRow";
import { AgentQuestionCard } from "../features/inbox/components/AgentQuestionCard";
import type { AgentQuestion } from "../features/inbox/services/agentQuestions";

const drawn = vi.hoisted(() => vi.fn());
vi.mock("../components/ui/bubble", () => ({
    Bubble: ({ header, children }: { header?: ReactNode; children?: ReactNode }) => {
        drawn();
        return (
            <div>
                {header}
                {children}
            </div>
        );
    },
}));

const row = (): BoardRow => ({
    taskId: 1,
    displayId: "AG-1",
    title: "Write the spec",
    projectId: 7,
    projectName: "Agents",
    app: "claude",
    at: "2027-01-01T00:00:00Z",
    dueDate: null,
    updates: [
        { kind: "comment", value: "Done", at: "2027-01-01T00:00:00Z", app: "claude", name: null },
    ],
});

const question = (): AgentQuestion => ({
    taskId: 1,
    displayId: "AG-1",
    taskTitle: "Pick a name",
    projectId: 7,
    commentId: 1,
    question: "Which name?",
    options: ["Ada", "Bo"],
    recommendation: "Ada",
    dueDate: null,
    askedBy: null,
    askedAt: "",
    path: "",
});

const wrap = (node: ReactNode) => (
    <CssVarsProvider>
        <MemoryRouter>{node}</MemoryRouter>
    </CssVarsProvider>
);

beforeEach(() => drawn.mockClear());

describe("a new read of the same data", () => {
    it("draws a task row again only when what it says changed", () => {
        const icon = () => null;
        const view = (data: BoardRow, signal: string) =>
            wrap(<AgentWorkRow Icon={icon} row={data} signals={[signal]} tone="info" />);
        const { rerender, getByText } = render(view(row(), "2 min ago"));
        rerender(view(row(), "2 min ago"));
        expect(drawn).toHaveBeenCalledTimes(1);
        rerender(view(row(), "3 min ago"));
        expect(drawn).toHaveBeenCalledTimes(2);
        rerender(view({ ...row(), title: "Write the plan" }, "3 min ago"));
        expect(drawn).toHaveBeenCalledTimes(3);
        getByText("Write the plan");
    });

    it("draws a question card again only when the question or its answer changed", () => {
        const answer = vi.fn();
        const view = (data: AgentQuestion, saved?: string) =>
            wrap(
                <AgentQuestionCard
                    outcome={saved ? { kind: "saved", answer: saved } : undefined}
                    question={data}
                    onAnswer={answer}
                />
            );
        const { rerender } = render(view(question()));
        rerender(view(question()));
        expect(drawn).toHaveBeenCalledTimes(1);
        rerender(view(question(), "Ada"));
        expect(drawn).toHaveBeenCalledTimes(2);
    });
});
