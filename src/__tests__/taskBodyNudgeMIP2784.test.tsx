import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TaskBodyNudge } from "../features/tasks/components/contents/base/TaskBodyNudge";
import { canStillBeStarted } from "../features/tasks/utils/canStillBeStarted";
import { countWords, isThinTaskBody } from "../features/tasks/utils/taskBodyWords";
import { getTaskContentTemplate } from "../features/tasks/utils/taskTemplates";
import type { TaskProps } from "../types/tasks";

const para = (text: string) => ({
    type: "paragraph" as const,
    content: [{ type: "text" as const, text, styles: {} }],
});
const LONG = "word ".repeat(25);

describe("thin task body (MIP-2784)", () => {
    it("counts an empty body and an untouched template as thin", () => {
        expect(isThinTaskBody([])).toBe(true);
        expect(isThinTaskBody(null)).toBe(true);
        expect(isThinTaskBody(getTaskContentTemplate())).toBe(true);
    });

    it("counts Japanese, which has no spaces", () => {
        expect(countWords("ログイン画面でエラーが出る")).toBeLessThan(20);
        expect(
            isThinTaskBody([
                para(
                    "ログイン画面で正しいパスワードを入れてもエラーが表示されて先に進めないので原因を調べて直す。"
                ),
            ])
        ).toBe(false);
    });

    it("counts nested blocks and screenshots", () => {
        expect(isThinTaskBody([{ ...para("a"), children: [para(LONG)] }])).toBe(false);
        expect(isThinTaskBody([{ type: "image" }])).toBe(false);
    });
});

describe("who is reminded", () => {
    const task = (status: string) =>
        ({
            status: { status },
            reporter: { userId: "r" },
            assignee: { userId: "a" },
        }) as unknown as TaskProps;

    it("is the reporter and the assignee, while the task is not finished", () => {
        expect(canStillBeStarted(task("Open"), "r")).toBe(true);
        expect(canStillBeStarted(task("WIP"), "a")).toBe(true);
        expect(canStillBeStarted(task("Open"), "other")).toBe(false);
        expect(canStillBeStarted(task("Closed"), "r")).toBe(false);
    });
});

describe("TaskBodyNudge", () => {
    beforeEach(() => localStorage.clear());
    afterEach(cleanup);

    const nudge = (over: Partial<Parameters<typeof TaskBodyNudge>[0]> = {}) => (
        <TaskBodyNudge
            editorThin={null}
            eligible
            storedBody={[]}
            taskId={1}
            userId="u"
            {...over}
        />
    );
    const line = () => screen.queryByTestId("task-body-nudge");

    it("shows for a thin task and keeps its place, unseen, once content is written", () => {
        const view = render(nudge());
        expect(line()).toBeVisible();
        view.rerender(nudge({ editorThin: false }));
        expect(line()).not.toBeVisible();
    });

    it("never appears after a task opened with content", () => {
        const view = render(nudge({ storedBody: [para(LONG)] }));
        view.rerender(nudge({ storedBody: [], editorThin: true }));
        expect(line()).toBeNull();
    });

    it("keeps its place, unseen, when the task is closed or reassigned", () => {
        const view = render(nudge());
        view.rerender(nudge({ eligible: false }));
        expect(line()).not.toBeVisible();
    });

    it("does not push the page down for someone who becomes the assignee", () => {
        const view = render(nudge({ eligible: false }));
        view.rerender(nudge());
        expect(line()).toBeNull();
    });

    it("stays dismissed for that task only", () => {
        const view = render(nudge());
        fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        expect(line()).toBeNull();
        view.unmount();
        const again = render(nudge());
        expect(line()).toBeNull();
        again.rerender(nudge({ taskId: 2 }));
        expect(line()).not.toBeNull();
    });
});
