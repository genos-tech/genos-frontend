/**
 * MIP-3286: open agent questions in the Inbox, with an optional one-tap answer.
 *
 * The fixture below is the real shape of `GET /api/v2/task/questions/open/` as written in
 * genos-api (origin/views/task/task_questions_views.py, MIP-3285). The answer endpoint is not
 * published yet; its 200/409/404 shapes are the ones requested in the task comment.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AgentQuestionCard } from "../features/inbox/components/AgentQuestionCard";
import { useOpenAgentQuestions } from "../features/inbox/hooks/useOpenAgentQuestions";
import {
    answerAgentQuestion,
    loadOpenAgentQuestions,
    mapQuestion,
    recommendedOption,
} from "../features/inbox/services/agentQuestions";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const get = vi.fn();
const post = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get, post }) }));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));

const wire = {
    task_id: 5232,
    display_id: "MIP-3286",
    task_title: "Open agent questions appear in the Inbox",
    project_id: 1,
    comment_id: 7,
    question: "Ship the card behind a switch?",
    options: ["Yes", "No", "Later"],
    recommendation: "yes",
    due_date: "2026-12-20",
    asked_by: { id: "u-agent", name: "a-inbox-q" },
    asked_at: "2026-12-18T07:00:00+00:00",
    path: "/workspace/tasks/project/1/task/5232",
};

beforeEach(() => {
    get.mockReset();
    post.mockReset();
});

describe("service", () => {
    it("maps the wire shape and finds the recommended option in any letter case", () => {
        const q = mapQuestion(wire)!;
        expect(q).toMatchObject({ taskId: 5232, commentId: 7, displayId: "MIP-3286" });
        expect(recommendedOption(q)).toBe("Yes");
        expect(recommendedOption({ options: ["A"], recommendation: "something else" })).toBeNull();
    });

    // MIP-4314: the server reads which option a recommendation with a reason means.
    it("takes the option the server names, and claims none it does not", () => {
        const said = { ...wire, recommendation: "Later: nothing waits for it" };
        expect(recommendedOption(mapQuestion({ ...said, recommended_option: "Later" })!)).toBe(
            "Later"
        );
        expect(recommendedOption(mapQuestion({ ...said, recommended_option: null })!)).toBeNull();
        // Not one of the buttons, so no button.
        expect(
            recommendedOption(mapQuestion({ ...said, recommended_option: "Soon" })!)
        ).toBeNull();
    });

    it("drops a row it could not answer", () => {
        expect(mapQuestion({ ...wire, comment_id: undefined })).toBeNull();
        expect(mapQuestion({ ...wire, question: "  " })).toBeNull();
    });

    it("reads an absent endpoint (404) or an off switch as no questions, a failure as unknown", async () => {
        get.mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } });
        expect(await loadOpenAgentQuestions("tok", "t1")).toEqual([]);
        get.mockResolvedValueOnce({ data: { questions: [], count: 0 } });
        expect(await loadOpenAgentQuestions("tok", "t1")).toEqual([]);
        get.mockRejectedValueOnce(new Error("offline"));
        expect(await loadOpenAgentQuestions("tok", "t1")).toBeNull();
    });

    it("sends the choice with where it was answered, and treats 409 as already answered", async () => {
        post.mockResolvedValueOnce({ data: {} });
        const q = mapQuestion(wire)!;
        expect(await answerAgentQuestion("tok", "t1", q, { choice: "Yes" })).toEqual({
            kind: "saved",
            answer: "Yes",
        });
        expect(post).toHaveBeenCalledWith(
            "/task/questions/answer/",
            expect.objectContaining({
                team_id: "t1",
                task_id: 5232,
                comment_id: 7,
                choice: "Yes",
                answered_where: "Genos",
            }),
            expect.anything()
        );
        post.mockRejectedValueOnce({
            isAxiosError: true,
            response: { status: 409, data: { answer: { choice: "No", where: "terminal" } } },
        });
        expect(await answerAgentQuestion("tok", "t1", q, { choice: "Yes" })).toEqual({
            kind: "already",
            elsewhere: { answer: "No", by: null, where: "terminal" },
        });
        post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } });
        expect((await answerAgentQuestion("tok", "t1", q, { choice: "Yes" })).kind).toBe("gone");
    });
});

const card = (props: Partial<React.ComponentProps<typeof AgentQuestionCard>> = {}) =>
    render(
        <CssVarsProvider>
            <AgentQuestionCard question={mapQuestion(wire)!} onAnswer={vi.fn()} {...props} />
        </CssVarsProvider>
    );

describe("card", () => {
    it("shows the question, every option, and marks the recommended one", () => {
        card();
        expect(screen.getByText("Ship the card behind a switch?")).toBeTruthy();
        for (const o of ["Yes", "No", "Later"]) {
            expect(screen.getByRole("button", { name: new RegExp(o) })).toBeTruthy();
        }
        expect(screen.getByRole("button", { name: "Yes (recommended)" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "No (recommended)" })).toBeNull();
    });

    it("answers on a tap and does not open the card behind it", () => {
        const onAnswer = vi.fn();
        const behind = vi.fn();
        render(
            <CssVarsProvider>
                <div onClick={behind}>
                    <AgentQuestionCard question={mapQuestion(wire)!} onAnswer={onAnswer} />
                </div>
            </CssVarsProvider>
        );
        fireEvent.click(screen.getByRole("button", { name: /^No$/ }));
        expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ commentId: 7 }), "No");
        expect(behind).not.toHaveBeenCalled();
    });

    it("shows the chosen answer in place instead of the buttons", () => {
        card({ outcome: { kind: "saved", answer: "Later" } });
        expect(screen.getByTestId("agent-question-answer").textContent).toContain("Later");
        expect(screen.queryByRole("button", { name: /^No$/ })).toBeNull();
    });

    it("says who got there first, calmly", () => {
        card({ outcome: { kind: "already", answer: "No", where: "terminal" } });
        expect(screen.getByTestId("agent-question-answer").textContent).toBe(
            "Already answered in terminal: No"
        );
    });

    it("keeps the buttons and says so when saving failed", () => {
        card({ outcome: { kind: "failed" } });
        expect(screen.getByRole("alert").textContent).toMatch(/answer anywhere else/);
        expect(screen.getByRole("button", { name: /^No$/ })).toBeTruthy();
    });
});

describe("hook: the card clears by itself", () => {
    it("drops a question answered elsewhere on the next read, keeps one answered here", async () => {
        const second = { ...wire, comment_id: 8, question: "Second?" };
        get.mockResolvedValue({ data: { questions: [wire, second], count: 2 } });
        const { result, rerender } = renderHook(({ key }) => useOpenAgentQuestions("t1", key), {
            initialProps: { key: 0 },
        });
        await waitFor(() => expect(result.current.cards).toHaveLength(2));

        // Answered in a terminal: the inbox refreshes, the read no longer lists it.
        get.mockResolvedValue({ data: { questions: [second], count: 1 } });
        rerender({ key: 1 });
        await waitFor(() => expect(result.current.cards).toHaveLength(1));
        expect(result.current.cards[0].question.commentId).toBe(8);

        // Answered on the card: it stays, showing the answer, after the server closes it.
        post.mockResolvedValue({ data: {} });
        get.mockResolvedValue({ data: { questions: [], count: 0 } });
        await act(async () => {
            await result.current.answer(result.current.cards[0].question, "Yes");
        });
        await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
        expect(result.current.cards).toHaveLength(1);
        expect(result.current.cards[0].outcome).toEqual({ kind: "saved", answer: "Yes" });
    });

    it("keeps the question open when saving fails", async () => {
        get.mockResolvedValue({ data: { questions: [wire], count: 1 } });
        post.mockRejectedValue(new Error("no endpoint"));
        const { result } = renderHook(() => useOpenAgentQuestions("t1", 0));
        await waitFor(() => expect(result.current.cards).toHaveLength(1));
        await act(async () => {
            await result.current.answer(result.current.cards[0].question, "Yes");
        });
        expect(result.current.cards[0].outcome).toEqual({ kind: "failed" });
    });

    it("shows nothing when the read fails or the endpoint is absent", async () => {
        get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        const { result } = renderHook(() => useOpenAgentQuestions("t1", 0));
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(result.current.cards).toEqual([]);
    });
});

describe("copy in all seven locales", () => {
    const catalogs = { en, ja, zh, es, fr, hi, ar } as const;
    for (const [locale, c] of Object.entries(catalogs)) {
        it(`${locale}: every string exists and keeps its tokens`, () => {
            const a = c.inbox?.agentQuestion as Record<string, string>;
            expect(c.inbox?.requestTypes?.agentQuestion).toBeTruthy();
            for (const k of [
                "hintLabel",
                "hint",
                "due",
                "answered",
                "already",
                "alreadyWhere",
                "failed",
                "recommendedOption",
            ]) {
                expect(typeof a[k]).toBe("string");
            }
            expect(a.due).toContain("{date}");
            expect(a.answered).toContain("{answer}");
            expect(a.alreadyWhere).toContain("{where}");
            expect(a.alreadyWhere).toContain("{answer}");
            expect(a.recommendedOption).toContain("{option}");
            if (locale !== "en") expect(a.failed).not.toBe(en.inbox.agentQuestion.failed);
        });
    }
});
