/**
 * MIP-3348: a question whose task closed is no longer waiting. The server lists it in `answered`
 * with `closed_with_task` and no answer; the Requests tab shows one quiet line "Closed with the task".
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AnsweredQuestionLine } from "../features/inbox/components/AnsweredQuestionLine";
import { mapAnswered } from "../features/inbox/services/agentQuestions";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

vi.mock("../services/api", () => ({ authApi: () => ({ get: vi.fn(), post: vi.fn() }) }));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));

const closed = {
    task_id: 5231,
    display_id: "MIP-3285",
    task_title: "An agent's question is a record",
    project_id: 1,
    comment_id: 11,
    question: "Please answer this once?",
    options: [],
    recommendation: "",
    due_date: null,
    asked_by: { id: "u1", name: "a-tq" },
    asked_at: "2026-12-18T10:55:53+00:00",
    path: "/workspace/tasks/project/1/task/5231",
    closed_with_task: true,
    closed_at: "2026-12-18T12:00:00+00:00",
    answer: null,
};

describe("closed with the task", () => {
    it("maps a closed row without an answer, and still drops an unanswered row that is not closed", () => {
        expect(mapAnswered(closed)!.closedWithTask).toEqual({ at: "2026-12-18T12:00:00+00:00" });
        expect(mapAnswered({ ...closed, closed_with_task: false })).toBeNull();
    });

    it("shows one quiet line with the words, not the answer", () => {
        render(
            <CssVarsProvider>
                <AnsweredQuestionLine question={mapAnswered(closed)!} />
            </CssVarsProvider>
        );
        const line = screen.getByTestId("agent-question-answered-line");
        expect(line.textContent).toContain("Please answer this once?");
        expect(line.textContent).toContain("Closed with the task");
        expect(line.textContent).not.toContain("Answered");
    });

    it("has the line in all seven locales", () => {
        for (const l of [en, ar, es, fr, hi, ja, zh]) {
            expect(l.inbox?.agentQuestion?.closedWithTask?.length ?? 0).toBeGreaterThan(0);
        }
    });
});
