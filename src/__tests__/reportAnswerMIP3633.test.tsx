/**
 * Report an answer of the Genos assistant (MIP-3633): the button under every answer, and what the
 * dialog sends. Nothing of it shows while the server's switch is off.
 */
import type { ComponentProps } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { AgentTurn, type AgentTurnProps } from "../features/agentQA/AgentTurn";
import { buildAgentTurnLabels } from "../features/agentQA/agentTurnLabels";
import { EMPTY_ASK_STATE } from "../features/agentQA/types";
import { plainAnswer } from "../features/safety/plainAnswer";
import { ReportHost } from "../features/safety/ReportHost";
import { closeReport, useReportTarget } from "../features/safety/reportStore";
import { SpotlightContent } from "../features/spotlight/SpotlightContent";
import { getMessages } from "../i18n";
import { runtimeConfigService } from "../services/runtimeConfig/runtimeConfigService";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));

const RUN = "0b0a3a52-6a1e-4d0f-9a53-3c1d7f0f7a11";
const LABEL = "Report answer…";
const labels = buildAgentTurnLabels(getMessages("en"), "spotlight");

const turnProps = (over: Partial<AgentTurnProps> = {}): AgentTurnProps => ({
    askedQuery: "What did we decide?",
    answer: "We ship **weekly** [task:12].",
    answerSources: [],
    toolEvents: [],
    askError: null,
    isCurrent: false,
    labels,
    runId: RUN,
    onFeedback: vi.fn(),
    onPreview: vi.fn(),
    ...over,
});

/** The report the last press asked for, as the store holds it. */
let asked: ReturnType<typeof useReportTarget> = null;
const Spy = () => {
    asked = useReportTarget();
    return null;
};

const renderTurn = (over: Partial<AgentTurnProps> = {}) =>
    render(
        <CssVarsProvider>
            <AgentTurn {...turnProps(over)} />
            <Spy />
            <ReportHost />
            <ToastHost />
        </CssVarsProvider>
    );

const button = () => screen.queryByRole("button", { name: LABEL });

let sent: unknown[] = [];

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());

beforeEach(() => {
    sent = [];
    server.use(
        http.post("*/api/v3/reports/", async ({ request }) => {
            sent.push(await request.json());
            return HttpResponse.json({ report: { id: "r1", goesTo: "support" } }, { status: 201 });
        }),
        http.get("*/api/v3/blocks/", () => HttpResponse.json({ blocks: [] }))
    );
    setSafetySwitch(true);
});

afterEach(() => {
    cleanup();
    act(() => {
        closeReport();
        __resetToasts();
    });
    server.resetHandlers();
    vi.restoreAllMocks();
});

describe("the button under an answer", () => {
    it("is not there while the switch is off", () => {
        setSafetySwitch(false);
        renderTurn();
        expect(button()).toBeNull();
        expect(runtimeConfigService.getSnapshot().config.report_and_block).toBeUndefined();
    });

    it("is there next to the thumbs", () => {
        renderTurn();
        expect(button()).toBeTruthy();
        expect(screen.getByRole("button", { name: labels.actions.feedbackUp })).toBeTruthy();
    });

    it("is not there while the answer is still being written, or without a run", () => {
        renderTurn({ isCurrent: true, isStreaming: true });
        expect(button()).toBeNull();
        cleanup();
        renderTurn({ runId: null });
        expect(button()).toBeNull();
        cleanup();
        renderTurn({ answer: "" });
        expect(button()).toBeNull();
    });

    it("is there on a collected past answer, which has no thumbs", () => {
        renderTurn({ runId: null, reportRunId: "run-of-a-teammate" });
        fireEvent.click(button() as HTMLElement);
        expect(asked?.item).toEqual({ kind: "assistant_answer", runId: "run-of-a-teammate" });
        expect(screen.queryByRole("button", { name: labels.actions.feedbackUp })).toBeNull();
    });

    it("is on an archived answer in History, also one that stopped half way", () => {
        const turn = (run_id: string, over: Record<string, string>) => ({
            run_id,
            query: "q",
            answer: "An answer",
            sources: [],
            error: null,
            status: "done",
            ...over,
        });
        render(
            <CssVarsProvider>
                <SpotlightContent
                    {...({
                        ask: EMPTY_ASK_STATE,
                        historyDetail: {
                            session_id: "s1",
                            turns: [
                                turn("run-1", {}),
                                turn("run-2", { status: "cancelled" }),
                                turn("run-3", { answer: "", status: "cancelled" }),
                                turn("run-4", { answer: "", error: "Broke", status: "error" }),
                            ],
                        },
                        historyIsLoading: false,
                        historyLoadFailed: false,
                        historyMode: "detail",
                        historySessions: [],
                        filterServices: [],
                        results: [],
                        turns: [],
                        query: "",
                        error: null,
                        isLoading: false,
                        aiAnswersEnabled: true,
                        onFeedback: vi.fn(),
                        onPreview: vi.fn(),
                        onQueryChange: vi.fn(),
                        onToggleFilterService: vi.fn(),
                        backToHistoryList: vi.fn(),
                        closeHistory: vi.fn(),
                        openHistory: vi.fn(),
                        viewHistorySession: vi.fn(),
                    } as unknown as ComponentProps<typeof SpotlightContent>)}
                />
            </CssVarsProvider>
        );
        expect(screen.getAllByRole("button", { name: LABEL })).toHaveLength(2);
    });
});

describe("the dialog", () => {
    const open = async () => {
        renderTurn();
        fireEvent.click(button() as HTMLElement);
        return screen.findByRole("dialog");
    };

    it("says that only Genos support gets it, and offers no block", async () => {
        const dialog = await open();
        expect(within(dialog).getByText("Report answer")).toBeTruthy();
        expect(within(dialog).getByText(/Your team doesn't see it\./)).toBeTruthy();
        const sendTo = within(dialog).getByRole("combobox", { name: "Send to" });
        expect(sendTo.textContent).toContain("Genos support");
        expect(sendTo).toHaveProperty("disabled", true);
        // The one switch is for the question: there is no person to block.
        expect(within(dialog).getAllByRole("switch")).toHaveLength(1);
        expect(within(dialog).queryByText(/Also block/)).toBeNull();
        // The answer is quoted as words, without the marks of its sources.
        expect(within(dialog).getByTestId("report-quote").textContent).toContain("We ship weekly");
        expect(within(dialog).getByTestId("report-quote").textContent).not.toContain("task:12");
    });

    it("stays fixed on Genos support after a reason is picked", async () => {
        // A comment inside a note or a task's text has the choice (reportContentMIP3631):
        // the lock that is there before any reason is the answer's alone.
        const dialog = await open();
        fireEvent.click(within(dialog).getByRole("radio", { name: "Something else" }));
        const sendTo = within(dialog).getByRole("combobox", { name: "Send to" });
        expect(sendTo.textContent).toContain("Genos support");
        expect(sendTo).toHaveProperty("disabled", true);
    });

    it("sends the answer without the question unless the person turns it on", async () => {
        const dialog = await open();
        fireEvent.click(within(dialog).getByRole("radio", { name: "Something else" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toEqual({
            item: { kind: "assistant_answer", runId: RUN },
            reason: "other",
            note: "",
            toSupport: false,
        });
        expect(await screen.findByText("Report sent to Genos support.")).toBeTruthy();
    });

    it("adds the question when the switch is on", async () => {
        const dialog = await open();
        fireEvent.click(within(dialog).getByRole("switch", { name: "Include the question" }));
        fireEvent.click(within(dialog).getByRole("radio", { name: "Spam or scam" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({
            item: { kind: "assistant_answer", runId: RUN, includeQuestion: true },
        });
    });
});

describe("plainAnswer", () => {
    it("keeps the words and drops the markup", () => {
        expect(
            plainAnswer("## Plan\n\n**Ship** `now`, see [the fix](task:12) [note:personal:4].")
        ).toBe("Plan\n\nShip now, see the fix.");
    });
});
