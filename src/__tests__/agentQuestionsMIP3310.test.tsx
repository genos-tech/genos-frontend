/**
 * MIP-3310: a text box for a question with no options, and the quiet 14-day history of answered
 * questions. Wire shape of `answered`: genos-api `GET /task/questions/open/?include_answered=1`.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AgentQuestionCard } from "../features/inbox/components/AgentQuestionCard";
import { AnsweredQuestionLine } from "../features/inbox/components/AnsweredQuestionLine";
import { useOpenAgentQuestions } from "../features/inbox/hooks/useOpenAgentQuestions";
import {
    loadAgentQuestions,
    mapAnswered,
    mapQuestion,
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
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

const open = {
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
};
const answeredTap = {
    ...open,
    comment_id: 13,
    question: "Does the card show buttons?",
    options: ["Yes", "No"],
    answer: {
        choice: "Yes",
        text: null,
        by: "ken",
        where: "Genos",
        at: "2026-12-18T11:01:33+00:00",
    },
};
const answeredTerminal = {
    ...open,
    comment_id: 9,
    question: "Round-trip test A",
    answer: {
        choice: null,
        text: "ok, answered from the terminal",
        by: "ken",
        where: "Claude Code terminal",
        at: "2026-12-18T10:55:44+00:00",
    },
};

beforeEach(() => {
    get.mockReset();
    post.mockReset();
});

const view = (ui: React.ReactElement) => render(<CssVarsProvider>{ui}</CssVarsProvider>);

describe("service", () => {
    it("maps an answered row: a choice or the typed text, where and when", () => {
        expect(mapAnswered(answeredTap)!.answer).toMatchObject({ text: "Yes", where: "Genos" });
        expect(mapAnswered(answeredTerminal)!.answer.text).toBe("ok, answered from the terminal");
    });

    it("drops an answered row with no answer", () => {
        expect(mapAnswered({ ...open })).toBeNull();
        expect(mapAnswered({ ...answeredTap, answer: { choice: " ", text: null } })).toBeNull();
    });

    it("asks for the history, and an older server without it gives none", async () => {
        get.mockResolvedValueOnce({
            data: { questions: [open], answered: [answeredTap, answeredTerminal], count: 1 },
        });
        const both = await loadAgentQuestions("tok", "t1");
        expect(get).toHaveBeenCalledWith(
            "/task/questions/open/",
            expect.objectContaining({ params: { team_id: "t1", include_answered: 1 } })
        );
        expect(both?.open).toHaveLength(1);
        expect(both?.answered).toHaveLength(2);
        get.mockResolvedValueOnce({ data: { questions: [open], count: 1 } });
        expect((await loadAgentQuestions("tok", "t1"))?.answered).toEqual([]);
    });
});

describe("card: a question with no options", () => {
    it("shows a text box and a send button that waits for words", () => {
        view(<AgentQuestionCard question={mapQuestion(open)!} onAnswer={vi.fn()} />);
        const send = screen.getByRole("button", { name: "Send answer" });
        expect((send as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "  fine  " } });
        expect((send as HTMLButtonElement).disabled).toBe(false);
    });

    it("sends the trimmed text on the button and on Enter", () => {
        const onAnswer = vi.fn();
        view(<AgentQuestionCard question={mapQuestion(open)!} onAnswer={onAnswer} />);
        const box = screen.getByLabelText("Your answer");
        fireEvent.change(box, { target: { value: " fine " } });
        fireEvent.click(screen.getByRole("button", { name: "Send answer" }));
        fireEvent.keyDown(box, { key: "Enter" });
        expect(onAnswer).toHaveBeenCalledTimes(2);
        expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ commentId: 11 }), {
            text: "fine",
        });
    });

    it("has no text box when there are options", () => {
        view(<AgentQuestionCard question={mapQuestion(answeredTap)!} onAnswer={vi.fn()} />);
        expect(screen.queryByLabelText("Your answer")).toBeNull();
    });

    it("shows Answered: <text> afterwards", () => {
        view(
            <AgentQuestionCard
                outcome={{ kind: "saved", answer: "fine" }}
                question={mapQuestion(open)!}
                onAnswer={vi.fn()}
            />
        );
        expect(screen.getByTestId("agent-question-answer").textContent).toBe("Answered: fine");
        expect(screen.queryByLabelText("Your answer")).toBeNull();
    });

    it("keeps what was typed when saving failed", () => {
        const { rerender } = view(
            <AgentQuestionCard question={mapQuestion(open)!} onAnswer={vi.fn()} />
        );
        fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "fine" } });
        rerender(
            <CssVarsProvider>
                <AgentQuestionCard
                    outcome={{ kind: "failed" }}
                    question={mapQuestion(open)!}
                    onAnswer={vi.fn()}
                />
            </CssVarsProvider>
        );
        expect((screen.getByLabelText("Your answer") as HTMLInputElement).value).toBe("fine");
        expect(screen.getByRole("alert")).toBeTruthy();
    });
});

describe("answered line", () => {
    it("shows the question, the answer, where and when, and nothing to press", () => {
        view(<AnsweredQuestionLine question={mapAnswered(answeredTerminal)!} />);
        const line = screen.getByTestId("agent-question-answered-line");
        expect(line.textContent).toContain("Round-trip test A");
        expect(line.textContent).toContain("Answered: ok, answered from the terminal");
        expect(line.textContent).toContain("Claude Code terminal");
        expect(line.querySelector("time")?.textContent).toMatch(/Dec 18/);
        expect(
            screen.queryAllByRole("button").filter((b) => !b.hasAttribute("data-inbox-target"))
        ).toEqual([]);
    });
});

describe("hook: history", () => {
    it("lists answered questions and leaves out one still shown as a card", async () => {
        get.mockResolvedValue({
            data: { questions: [open], answered: [answeredTap, answeredTerminal], count: 1 },
        });
        const { result } = renderHook(() => useOpenAgentQuestions("t1", 0));
        await waitFor(() => expect(result.current.history).toHaveLength(2));
        expect(result.current.cards).toHaveLength(1);

        // Answered with typed text on this device: it posts answer_text and stays a card
        // (showing the answer) until the server lists it as answered; never both at once.
        post.mockResolvedValue({ data: {} });
        get.mockResolvedValue({
            data: {
                questions: [],
                answered: [{ ...answeredTerminal, comment_id: 11, question: open.question }],
                count: 0,
            },
        });
        await act(async () => {
            await result.current.answer(result.current.cards[0].question, { text: "fine" });
        });
        expect(post).toHaveBeenCalledWith(
            "/task/questions/answer/",
            expect.objectContaining({ answer_text: "fine", comment_id: 11 }),
            expect.anything()
        );
        await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
        expect(result.current.cards).toHaveLength(1);
        expect(result.current.cards[0].outcome).toEqual({ kind: "saved", answer: "fine" });
        expect(result.current.history.map((h) => h.commentId)).not.toContain(11);
    });
});

describe("copy in all seven locales", () => {
    const catalogs = { en, ja, zh, es, fr, hi, ar } as const;
    for (const [locale, c] of Object.entries(catalogs)) {
        it(`${locale}: the text box strings exist`, () => {
            const a = c.inbox?.agentQuestion as Record<string, string>;
            expect(a.answerPlaceholder).toBeTruthy();
            expect(a.send).toBeTruthy();
            if (locale !== "en") expect(a.send).not.toBe(en.inbox.agentQuestion.send);
        });
    }
});
