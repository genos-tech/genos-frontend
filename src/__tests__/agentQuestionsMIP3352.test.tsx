/**
 * MIP-3352: an agent's question shows under its task comment too. The decider answers there (the
 * Inbox card's own parts), everyone else reads its state, and the two places stay in step.
 *
 * Pinned: the wire rows map (an unknown state or an answer without text is dropped); a poll that
 * finds nothing new keeps the same objects; the strip draws controls for the decider, one waiting
 * line for others, the answer line (by whom, where, when) once answered and the quiet "Closed with
 * the task" line; a tap or double-click on them does not open the comment; the comment bubble draws
 * the strip only when given a question; answering in the task clears the Inbox read and the count,
 * answering in the Inbox updates the open task; the read goes again every minute only while a
 * question waits; a server without the endpoint leaves the comments plain; all seven locales have
 * the new words.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AnswerStatusLine } from "../features/inbox/components/AnswerStatus";
import { useOpenAgentQuestions } from "../features/inbox/hooks/useOpenAgentQuestions";
import { TaskQuestionStrip } from "../features/tasks/components/contents/base/sub/TaskQuestionStrip";
import {
    TASK_QUESTIONS_REFRESH_MS,
    useTaskQuestions,
} from "../features/tasks/hooks/useTaskQuestions";
import {
    mapTaskQuestion,
    NO_TASK_QUESTIONS,
    settleQuestions,
} from "../features/tasks/services/taskQuestions";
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
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));

const wire = (o: Record<string, unknown> = {}) => ({
    comment_id: 1,
    question: "Ship on Friday?",
    options: ["Yes", "No"],
    recommendation: "Yes",
    due_date: "2026-12-20",
    decider: { id: "u1", name: "Ken" },
    asked_by: { id: "a1", name: "a-agent" },
    asked_at: "2026-12-19T09:00:00+00:00",
    state: "open",
    can_answer: true,
    answer: null,
    ...o,
});
const answeredWire = (o: Record<string, unknown> = {}) =>
    wire({
        state: "answered",
        can_answer: false,
        answer: {
            choice: "Yes",
            text: null,
            by: "Ken",
            where: "Claude Code terminal",
            at: "2026-12-19T10:15:00+00:00",
        },
        ...o,
    });
const openWire = (id = 1) => ({
    task_id: 42,
    display_id: "MIP-1",
    task_title: "Decide",
    project_id: 7,
    comment_id: id,
    question: "Ship on Friday?",
    options: ["Yes", "No"],
    recommendation: "Yes",
    due_date: null,
    asked_by: null,
    asked_at: "2026-12-19T09:00:00+00:00",
    path: "/workspace/tasks/project/7/task/42",
});

// What the server holds for task 42: the one question, open until somebody answers it.
let answered = false;
const serve = () => {
    get.mockImplementation(async (url: string) => {
        if (url === "/task/questions/by-task/") {
            return { data: { questions: [answered ? answeredWire() : wire()] } };
        }
        return answered
            ? { data: { questions: [], count: 0, answered: [] } }
            : { data: { questions: [openWire()], count: 1 } };
    });
    post.mockImplementation(async () => {
        answered = true;
        return { data: { answered: "Yes" } };
    });
};

beforeEach(() => {
    get.mockReset();
    post.mockReset();
    answered = false;
});

const strip = (w: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
    const onAnswer = vi.fn();
    const onClick = vi.fn();
    const onDoubleClick = vi.fn();
    const view = render(
        <CssVarsProvider>
            {/* The comment bubble is clickable (deep link) and double-clickable (to-do). */}
            <div onClick={onClick} onDoubleClick={onDoubleClick}>
                <TaskQuestionStrip question={mapTaskQuestion(w)!} onAnswer={onAnswer} {...extra} />
            </div>
        </CssVarsProvider>
    );
    return { ...view, onAnswer, onClick, onDoubleClick };
};

describe("the wire", () => {
    it("maps the three states", () => {
        const open = mapTaskQuestion(wire())!;
        expect(open).toMatchObject({
            commentId: 1,
            options: ["Yes", "No"],
            recommendation: "Yes",
            state: "open",
            canAnswer: true,
            decider: { id: "u1", name: "Ken" },
        });
        expect(mapTaskQuestion(answeredWire())!.answer).toEqual({
            text: "Yes",
            by: "Ken",
            where: "Claude Code terminal",
            at: "2026-12-19T10:15:00+00:00",
            pickedUp: null,
        });
        const closed = mapTaskQuestion(
            wire({
                state: "closed_with_task",
                can_answer: false,
                closed_at: "2026-12-19T12:00:00Z",
            })
        )!;
        expect(closed).toMatchObject({ state: "closed_with_task", canAnswer: false });
        expect(closed.closedAt).toBe("2026-12-19T12:00:00Z");
    });

    it("only an open question can be answered, whatever the row says", () => {
        expect(mapTaskQuestion(answeredWire({ can_answer: true }))!.canAnswer).toBe(false);
        expect(mapTaskQuestion(wire({ can_answer: undefined }))!.canAnswer).toBe(false);
    });

    it("drops what it can not show, so that comment stays plain text", () => {
        expect(mapTaskQuestion(wire({ state: "someday" }))).toBeNull();
        expect(mapTaskQuestion(wire({ comment_id: undefined }))).toBeNull();
        expect(mapTaskQuestion(wire({ question: "  " }))).toBeNull();
        expect(mapTaskQuestion(answeredWire({ answer: null }))).toBeNull();
    });

    it("keeps the same objects when a read finds nothing new", () => {
        const a = mapTaskQuestion(wire())!;
        const again = [mapTaskQuestion(wire())!];
        expect(settleQuestions([a], again)).toEqual([a]);
        expect(settleQuestions([a], again)[0]).toBe(a);
        const same = [a];
        expect(settleQuestions(same, again)).toBe(same);
        const changed = settleQuestions([a], [mapTaskQuestion(answeredWire())!]);
        expect(changed[0].state).toBe("answered");
        expect(settleQuestions([a], [])).toBe(NO_TASK_QUESTIONS);
    });
});

describe("the strip under the comment", () => {
    it("gives the decider the Inbox controls: the recommended option is solid with a star", () => {
        const { onAnswer } = strip(wire());
        const yes = screen.getByRole("button", { name: "Yes (recommended)" });
        expect(yes).toBeInTheDocument();
        fireEvent.click(yes);
        expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ commentId: 1 }), "Yes");
        fireEvent.click(screen.getByRole("button", { name: "No" }));
        expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ commentId: 1 }), "No");
    });

    it("gives a question with no options a text box that sends on Enter", () => {
        const { onAnswer } = strip(wire({ options: [], recommendation: "" }));
        const box = screen.getByPlaceholderText("Your answer");
        fireEvent.change(box, { target: { value: "  After the call " } });
        fireEvent.keyDown(box, { key: "Enter" });
        expect(onAnswer).toHaveBeenCalledWith(expect.anything(), { text: "After the call" });
    });

    it("shows what a tap did, in place, as in the Inbox", () => {
        strip(wire(), { outcome: { kind: "saved", answer: "Yes" } });
        expect(screen.getByTestId("agent-question-answer").textContent).toBe("Saved: Yes");
        expect(screen.queryByRole("button", { name: "No" })).toBeNull();
    });

    it("leaves a person who does not decide with no buttons and a line saying who it waits for", () => {
        // The fixture is due 2026-12-20: on that day the line says "Due Today", so the clock is
        // the day before, whatever day the test runs (MIP-3417). Only Date is faked.
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-19T03:00:00Z"));
        try {
            strip(wire({ can_answer: false }));
            expect(screen.queryByRole("button")).toBeNull();
            expect(screen.queryByPlaceholderText("Your answer")).toBeNull();
            const line = screen.getByTestId("task-question-waiting");
            expect(line.textContent).toContain("Waiting for Ken");
            expect(line.textContent).toMatch(/Due .*2026/);
        } finally {
            vi.useRealTimers();
        }
    });

    it("says nothing for a question nobody is named on", () => {
        const { container } = strip(wire({ can_answer: false, decider: null }));
        expect(container.querySelector('[data-testid="task-question-waiting"]')).toBeNull();
    });

    it("shows the answer with who gave it, where and when, once answered anywhere", () => {
        strip(answeredWire());
        const line = screen.getByTestId("agent-question-status-line");
        expect(line.textContent).toMatch(
            /^Saved: Yes · by Ken · Claude Code terminal · Dec 19, \d{1,2}:15/
        );
        expect(line.querySelector("time")?.getAttribute("title")).toBe(
            "2026-12-19T10:15:00+00:00"
        );
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("hands focus to the answer line that replaces the control the person just used", () => {
        const { unmount } = strip(answeredWire(), { outcome: { kind: "saved", answer: "Yes" } });
        expect(document.activeElement).toBe(screen.getByTestId("agent-question-status-line"));
        unmount();
        // An answer that arrived from elsewhere does not take focus.
        strip(answeredWire());
        expect(document.activeElement).not.toBe(screen.getByTestId("agent-question-status-line"));
    });

    it("shows a typed answer as the answer", () => {
        strip(
            answeredWire({
                answer: { choice: null, text: "After the call", by: "Ken", where: null, at: "" },
            })
        );
        expect(screen.getByTestId("agent-question-status-line").textContent).toContain(
            "Saved: After the call · by Ken"
        );
    });

    it("shows the quiet line, not an answer, for a question closed with its task", () => {
        strip(
            wire({
                state: "closed_with_task",
                can_answer: false,
                closed_at: "2026-12-19T12:00:00Z",
            })
        );
        const text = screen.getByTestId("agent-question-status-line").textContent ?? "";
        expect(text).toMatch(/^Closed with the task · Dec 19/);
        expect(text).not.toContain("Saved");
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("keeps taps and double-clicks on the controls and the state from opening the comment", () => {
        const open = strip(wire());
        fireEvent.click(screen.getByRole("button", { name: "No" }));
        fireEvent.doubleClick(screen.getByRole("button", { name: "No" }));
        expect(open.onClick).not.toHaveBeenCalled();
        expect(open.onDoubleClick).not.toHaveBeenCalled();
        open.unmount();
        const done = strip(answeredWire());
        fireEvent.click(screen.getByTestId("task-question-state"));
        fireEvent.doubleClick(screen.getByTestId("task-question-state"));
        expect(done.onClick).not.toHaveBeenCalled();
        expect(done.onDoubleClick).not.toHaveBeenCalled();
    });

    it("leaves the Inbox's own answer line words alone (no 'by' where the reader answered)", () => {
        render(
            <CssVarsProvider>
                <AnswerStatusLine
                    facts={{ closedWithTask: false, answer: "Yes", where: "Genos", at: "" }}
                />
            </CssVarsProvider>
        );
        expect(screen.getByTestId("agent-question-status-line").textContent).toBe(
            "Saved: Yes · Genos"
        );
    });
});

describe("both places stay in step", () => {
    const both = () => {
        const inbox = renderHook(() => useOpenAgentQuestions("t1", 0));
        const task = renderHook(() => useTaskQuestions("t1", 42, 0));
        return { inbox, task };
    };

    it("reads the questions of the task once for its comments", async () => {
        serve();
        const { task } = both();
        await waitFor(() => expect(task.result.current.byComment.get(1)?.state).toBe("open"));
        const byTask = get.mock.calls.filter((c) => c[0] === "/task/questions/by-task/");
        expect(byTask).toHaveLength(1);
        expect(byTask[0][1]).toEqual({
            params: { team_id: "t1", task_id: 42 },
            suppressErrorToast: true,
        });
    });

    it("clears the Inbox card and the count when the question is answered in the task", async () => {
        serve();
        const { inbox, task } = both();
        await waitFor(() => expect(inbox.result.current.openCount).toBe(1));
        await waitFor(() => expect(task.result.current.byComment.get(1)).toBeDefined());

        await act(async () => {
            await task.result.current.answer(task.result.current.byComment.get(1)!, "Yes");
        });

        // Through the one answer endpoint, as the Inbox card does.
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][0]).toBe("/task/questions/answer/");
        expect(post.mock.calls[0][1]).toEqual({
            team_id: "t1",
            task_id: 42,
            comment_id: 1,
            choice: "Yes",
            answered_where: "Genos",
        });
        await waitFor(() => expect(inbox.result.current.openCount).toBe(0));
        await waitFor(() => expect(task.result.current.byComment.get(1)?.state).toBe("answered"));
        expect(task.result.current.byComment.get(1)?.answer?.text).toBe("Yes");
    });

    it("shows the answer in the open task when the question is answered on the Inbox card", async () => {
        serve();
        const { inbox, task } = both();
        await waitFor(() => expect(inbox.result.current.cards).toHaveLength(1));
        await waitFor(() => expect(task.result.current.byComment.get(1)?.state).toBe("open"));

        await act(async () => {
            await inbox.result.current.answer(inbox.result.current.cards[0].question, "Yes");
        });

        await waitFor(() => expect(task.result.current.byComment.get(1)?.state).toBe("answered"));
    });

    it("keeps the controls and says so when the save fails, and tells nobody else", async () => {
        serve();
        post.mockRejectedValue(new Error("down"));
        const { inbox, task } = both();
        await waitFor(() => expect(task.result.current.byComment.get(1)).toBeDefined());
        await waitFor(() => expect(inbox.result.current.openCount).toBe(1));
        const reads = get.mock.calls.length;
        await act(async () => {
            await task.result.current.answer(task.result.current.byComment.get(1)!, "No");
        });
        expect(task.result.current.outcomes[1]).toEqual({ kind: "failed" });
        expect(task.result.current.byComment.get(1)?.state).toBe("open");
        expect(inbox.result.current.openCount).toBe(1);
        expect(get.mock.calls.length).toBe(reads);
    });

    it("says who answered first when somebody else got there a moment ago", async () => {
        serve();
        post.mockRejectedValue({
            isAxiosError: true,
            response: {
                status: 409,
                data: { answer: { choice: "No", by: "Mia", where: "Claude Code terminal" } },
            },
        });
        const { task } = both();
        await waitFor(() => expect(task.result.current.byComment.get(1)).toBeDefined());
        await act(async () => {
            await task.result.current.answer(task.result.current.byComment.get(1)!, "Yes");
        });
        expect(task.result.current.outcomes[1]).toEqual({
            kind: "already",
            answer: "No",
            where: "Claude Code terminal",
        });
    });
});

describe("the read", () => {
    it("keeps looking for the pick-up of a fresh answer, and stops once it is there", async () => {
        vi.useFakeTimers({ now: new Date("2026-12-19T10:16:00Z") });
        try {
            let picked: { app: string; at: string } | null = null;
            get.mockImplementation(async () => ({
                data: {
                    questions: [
                        answeredWire({
                            answer: {
                                choice: "Yes",
                                at: "2026-12-19T10:15:00+00:00",
                                picked_up: picked,
                            },
                        }),
                    ],
                },
            }));
            const task = renderHook(() => useTaskQuestions("t1", 42, 0));
            const beat = (times = 1) =>
                act(async () => {
                    await vi.advanceTimersByTimeAsync(TASK_QUESTIONS_REFRESH_MS * times);
                });
            // The first read renders before the clock moves on.
            await beat(0);
            await beat();
            expect(get.mock.calls).toHaveLength(2);
            picked = { app: "claude", at: "2026-12-19T10:18:00+00:00" };
            await beat();
            expect(task.result.current.byComment.get(1)?.answer?.pickedUp).toEqual(picked);
            const seen = get.mock.calls.length;
            await beat(3);
            expect(get.mock.calls).toHaveLength(seen);
        } finally {
            vi.useRealTimers();
        }
    });

    it("looks again every minute while a question waits, and not when none does", async () => {
        vi.useFakeTimers();
        try {
            serve();
            const task = renderHook(() => useTaskQuestions("t1", 42, 0));
            await act(async () => {
                await vi.advanceTimersByTimeAsync(0);
            });
            expect(task.result.current.byComment.get(1)?.state).toBe("open");
            const byTask = () => get.mock.calls.filter((c) => c[0] === "/task/questions/by-task/");
            expect(byTask()).toHaveLength(1);
            await act(async () => {
                await vi.advanceTimersByTimeAsync(TASK_QUESTIONS_REFRESH_MS);
            });
            expect(byTask()).toHaveLength(2);

            // Answered somewhere else: the next look finds it, and the beat stops.
            answered = true;
            await act(async () => {
                await vi.advanceTimersByTimeAsync(TASK_QUESTIONS_REFRESH_MS);
            });
            expect(task.result.current.byComment.get(1)?.state).toBe("answered");
            const seen = byTask().length;
            await act(async () => {
                await vi.advanceTimersByTimeAsync(TASK_QUESTIONS_REFRESH_MS * 3);
            });
            expect(byTask()).toHaveLength(seen);
        } finally {
            vi.useRealTimers();
        }
    });

    it("reads again when the comments change, and when the tab comes back", async () => {
        serve();
        const task = renderHook(({ n }) => useTaskQuestions("t1", 42, n), {
            initialProps: { n: 1 },
        });
        await waitFor(() => expect(task.result.current.byComment.size).toBe(1));
        const byTask = () => get.mock.calls.filter((c) => c[0] === "/task/questions/by-task/");
        expect(byTask()).toHaveLength(1);
        task.rerender({ n: 2 });
        await waitFor(() => expect(byTask()).toHaveLength(2));
        await act(async () => {
            document.dispatchEvent(new Event("visibilitychange"));
        });
        await waitFor(() => expect(byTask()).toHaveLength(3));
    });

    it("leaves the comments plain on a server without the endpoint or with the switch off", async () => {
        get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        const old = renderHook(() => useTaskQuestions("t1", 42, 0));
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(old.result.current.byComment.size).toBe(0);
        get.mockReset();
        get.mockResolvedValue({ data: { questions: [] } });
        const off = renderHook(() => useTaskQuestions("t1", 43, 0));
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(off.result.current.byComment.size).toBe(0);
    });

    it("keeps what is shown when a read fails, and drops it for another task", async () => {
        serve();
        const task = renderHook(({ id }) => useTaskQuestions("t1", id, 0), {
            initialProps: { id: 42 },
        });
        await waitFor(() => expect(task.result.current.byComment.size).toBe(1));
        get.mockRejectedValue(new Error("offline"));
        await act(async () => {
            document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(task.result.current.byComment.size).toBe(1);
        task.rerender({ id: 43 });
        await waitFor(() => expect(task.result.current.byComment.size).toBe(0));
    });
});

describe("the words", () => {
    it("are in all seven locales", () => {
        for (const l of [en, ar, es, fr, hi, ja, zh]) {
            expect(l.inbox?.agentQuestion?.answeredBy).toContain("{name}");
            expect(l.inbox?.agentQuestion?.waitingFor).toContain("{name}");
        }
    });
});
