/**
 * The six product events (MIP-3333): each is sent once, after the server confirmed the action,
 * only by someone who accepted the text that names them, and never for a demo or guest account.
 *
 * Asserted at the edge: the real `analytics` wrapper with posthog-js replaced by a recorder, and
 * every recorded event passed through the `before_send` the wrapper handed to the library.
 */
import type { CaptureResult } from "posthog-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { saveAnswerAsNote } from "../features/agentQA/saveAnswer/saveAnswerAsNote";
import { saveCapture } from "../features/desktop/saveCapture";
import { answerAgentQuestion } from "../features/inbox/services/agentQuestions";
import { createEmptyChatNote } from "../features/notes/chat-notes/services/createEmptyChatNote";
import { createEmptyMyNote } from "../features/notes/my-notes/services/createEmptyMyNote";
import { createEmptyTaskNote } from "../features/notes/task-notes/services/createEmptyTaskNote";
import { createDiagramSubtask } from "../features/tasks/diagram/services/createDiagramSubtask";
import { createEmptyTask } from "../features/tasks/services/createEmptyTask";
import { createQuickTask } from "../features/tasks/services/createQuickTask";
import { uploadNewTask } from "../features/tasks/services/uploadNewTask";
import { askAgentStream } from "../services/agentApi";
import { analytics } from "../services/analytics";
import { ChannelService, channelService } from "../services/channel/channelService";
import { readConsent } from "../services/consentStorage";
import { chooseConsent } from "../services/marketingConsent";
import { submitConsentDecision } from "../services/mcpConnections";
import { noteAccountMark } from "../services/privateProfileStore";
import { setGuestTeam } from "../services/productEvents";
import type { UserProps } from "../types/admin";

const posthog = vi.hoisted(() => ({
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    unregister: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: posthog }));

const api = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock("../services/api", async (original) => ({
    ...(await original<typeof import("../services/api")>()),
    authApi: () => api,
}));
vi.mock("../features/tasks/services/addTask", () => ({
    addTask: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../features/tasks/utils/TaskMessageTemplate", () => ({
    taskMessageTemplate: () => [{ type: "paragraph", content: "task created" }],
}));

const CONSENT = "genos-marketing-consent:v1";
const SECRET = "SECRET-title-or-typed-text";
const myself = { teamId: "t1", userId: "u1", userName: "Me" } as unknown as UserProps;

let beforeSend: (event: CaptureResult) => CaptureResult | null;

/** What leaves the browser: every captured event, after the sanitizer. */
const sent = (): CaptureResult[] =>
    posthog.capture.mock.calls.flatMap(([event, properties]) => {
        const out = beforeSend({
            uuid: "u",
            event,
            properties: {
                ...(properties ?? {}),
                $current_url: `https://genosai.dev/workspace/tasks?q=${SECRET}#${SECRET}`,
                title: "Tasks",
            },
        } as CaptureResult);
        return out ? [out] : [];
    });
const sentNames = () => sent().map((e) => e.event);

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const refused = () => ({ ok: false, status: 500, json: async () => ({}), headers: new Headers() });

const taskContent = (over: Record<string, unknown> = {}) =>
    ({
        id: 101,
        title: SECRET,
        project: { projectId: 7, projectName: SECRET, systemUserId: "sys" },
        assignee: myself,
        reporter: myself,
        priority: { priority: "High" },
        effortLevel: { level: "Low" },
        status: { status: "Open" },
        body: [],
        dueDate: "",
        links: [],
        tags: [],
        chatType: 3,
        parentTaskId: null,
        rootTaskId: null,
        attachments: [],
        ...over,
    }) as never;

const submitTaskForm = (content = taskContent()) =>
    uploadNewTask({
        socket: null,
        myself,
        taskContent: content,
        useCM: {
            isThreadVisible: false,
            currentMainChat: null,
            currentThreadChat: null,
            setCurrentThreadChat: vi.fn(),
        } as never,
        accessToken: "tok",
        setTitleError: vi.fn(),
        setTitleErrorOpen: vi.fn(),
        setCurrentPreviewTaskId: vi.fn(),
    });

/** A send over a socket whose ack is `ack`. */
const sendMessage = async (ack: unknown, automatic?: boolean) => {
    const service = new ChannelService();
    service.setSocket({
        connected: true,
        emit: (_event: string, _payload: unknown, reply: (a: unknown) => void) => reply(ack),
    } as unknown as Parameters<ChannelService["setSocket"]>[0]);
    await service
        .send("c1", [], { bodyText: SECRET, ...(automatic ? { automatic } : {}) })
        .catch(() => undefined);
};
const acked = {
    ok: true,
    data: { id: "m1", channelId: "c1", body: [], bodyText: SECRET, sender: { userId: "u1" } },
};

const ask = (response: unknown) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    return askAgentStream({
        query: SECRET,
        teamId: "t1",
        accessToken: "tok",
        onError: vi.fn(),
    } as unknown as Parameters<typeof askAgentStream>[0]);
};
const stream = () => new Response("", { status: 200 });

const allow = () =>
    submitConsentDecision("tok", {} as never, {
        allow: true,
        scopes: [],
        teamIds: ["t1"],
        defaultTeamId: "t1",
    });

/** Every way a person does one of the six things, each succeeding once. */
const ACTIONS: Array<[name: string, event: string, run: () => Promise<unknown>]> = [
    [
        "quick add",
        "task_created",
        () => {
            vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ task: { task_id: 1 } })));
            return createQuickTask({
                myself,
                accessToken: "tok",
                projectId: 7,
                title: SECRET,
            } as never);
        },
    ],
    [
        "the create form",
        "task_created",
        () => {
            vi.stubGlobal(
                "fetch",
                vi.fn().mockResolvedValue(ok({ task: { task_id: 101, displayId: "P-1" } }))
            );
            return submitTaskForm();
        },
    ],
    [
        "a sub-task from the diagram",
        "task_created",
        () => {
            api.post.mockResolvedValue({ data: { task: { task_id: 2 } } });
            return createDiagramSubtask(myself, 1, 5, "tok", SECRET);
        },
    ],
    [
        "a personal note",
        "note_created",
        () => {
            api.post.mockResolvedValue({ data: { noteId: 1 } });
            return createEmptyMyNote(myself, null, SECRET, "tok");
        },
    ],
    [
        "a chat note",
        "note_created",
        () => {
            api.post.mockResolvedValue({ data: { noteId: 1 } });
            return createEmptyChatNote(myself, null, 1, "c1", false, null as never, SECRET, "tok");
        },
    ],
    [
        "a task note",
        "note_created",
        () => {
            api.post.mockResolvedValue({ data: { noteId: 1 } });
            return createEmptyTaskNote(myself, null, 7, 101, SECRET, "tok");
        },
    ],
    [
        "an answer saved as a note",
        "note_created",
        () => {
            api.post.mockResolvedValue({ data: { noteId: 1 } });
            return saveAnswerAsNote({
                accessToken: "tok",
                teamId: "t1",
                userId: "u1",
                title: SECRET,
                blocks: [],
            });
        },
    ],
    [
        "a desktop quick note",
        "note_created",
        () => {
            api.post.mockResolvedValue({ data: { noteId: 1 } });
            return saveCapture({ accessToken: "tok", teamId: "t1", userId: "u1" }, {
                kind: "note",
                text: SECRET,
            } as never);
        },
    ],
    ["a chat message", "message_sent", () => sendMessage(acked)],
    ["a question to Genos", "spotlight_asked", () => ask(stream())],
    [
        "an answer to an agent",
        "agent_question_answered",
        () => {
            api.post.mockResolvedValue({ data: {} });
            return answerAgentQuestion("tok", "t1", { taskId: 1, commentId: 2 } as never, {
                answerText: SECRET,
            });
        },
    ],
    [
        "allowing an AI app",
        "ai_app_connected",
        () => {
            api.post.mockResolvedValue({ data: { redirect_to: "https://app.example/cb" } });
            return allow();
        },
    ],
];

const runAll = async () => {
    for (const [, , run] of ACTIONS) await run();
};

beforeAll(async () => {
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    vi.stubEnv("VITE_POSTHOG_HOST", "https://eu.i.posthog.com");
    chooseConsent("accepted", "app");
    await analytics.whenReady();
    beforeSend = posthog.init.mock.calls[0][1].before_send;
});

beforeEach(() => {
    chooseConsent("accepted", "app");
    noteAccountMark({ is_internal: false, is_demo: false });
    setGuestTeam(false);
    posthog.capture.mockClear();
    api.post.mockReset();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("after the server confirmed", () => {
    it.each(ACTIONS)("%s sends %s once, with nothing of ours on it", async (_name, event, run) => {
        await run();

        expect(sentNames()).toEqual([event]);
        // The library's own call carried no properties from us.
        expect(posthog.capture.mock.calls[0][1]).toBeUndefined();
        expect(JSON.stringify(sent())).not.toContain("SECRET");
    });

    it("allowing an AI app is handed to the beacon, which survives the redirect", async () => {
        api.post.mockResolvedValue({ data: { redirect_to: "https://app.example/cb" } });
        await allow();
        expect(posthog.capture.mock.calls[0][2]).toMatchObject({ transport: "sendBeacon" });
    });

    it("a form retried after a failed upload counts the task once", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ task: { task_id: 202 } })));
        await submitTaskForm(taskContent({ id: 202 }));
        await submitTaskForm(taskContent({ id: 202 }));
        expect(sentNames()).toEqual(["task_created"]);
    });

    it("a task made from a thread is not also a message sent", async () => {
        const send = vi.spyOn(channelService, "send").mockResolvedValue({ id: "m" } as never);
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ task: { task_id: 303 } })));
        await submitTaskForm(taskContent({ id: 303, chatType: 1, chatId: "dm", threadId: "th" }));
        expect(send.mock.calls[0][2]).toMatchObject({ automatic: true });
        expect(sentNames()).toEqual(["task_created"]);
        send.mockRestore();
    });

    it("a card the app posts itself is not a message sent", async () => {
        await sendMessage(acked, true);
        expect(sentNames()).toEqual([]);
    });
});

describe("nothing is sent when the action did not happen", () => {
    it("on a refused request", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(refused()));
        api.post.mockRejectedValue(new Error("500"));
        await createQuickTask({ myself, accessToken: "tok", projectId: 7 } as never).catch(
            () => undefined
        );
        await submitTaskForm(taskContent({ id: 404 }));
        await createDiagramSubtask(myself, 1, 5, "tok");
        await createEmptyMyNote(myself, null, "t", "tok");
        await createEmptyChatNote(myself, null, 1, "c1", false, null as never, "t", "tok");
        await createEmptyTaskNote(myself, null, 7, 101, "t", "tok");
        await answerAgentQuestion("tok", "t1", { taskId: 1, commentId: 2 } as never, {
            choice: "a",
        });
        await allow();
        await sendMessage({ ok: false, code: "BACKEND_ERROR", message: "no" });
        await ask(refused());
        expect(sentNames()).toEqual([]);
    });

    it("when an AI app is refused by the person", async () => {
        api.post.mockResolvedValue({ data: { redirect_to: "https://app.example/cb" } });
        await submitConsentDecision("tok", {} as never, { allow: false });
        expect(sentNames()).toEqual([]);
    });

    it("for the create form's blank row, or an imported note", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ task: { task_id: 9 } })));
        await createEmptyTask({ myself, projectId: 7, accessToken: "tok" } as never);
        api.post.mockResolvedValue({ data: { noteId: 1 } });
        await createEmptyMyNote(myself, null, "t", "tok", null, [], true);
        expect(sentNames()).toEqual([]);
    });

    it("on the socket's echo of a message", () => {
        channelService.handleMessageCreated(acked.data as never);
        expect(sentNames()).toEqual([]);
    });
});

describe("who sends nothing", () => {
    const expectOnlyPageview = async () => {
        await runAll();
        analytics.capture("$pageview", { path: "/tasks" });
        expect(sentNames()).toEqual(["$pageview"]);
    };

    it("someone whose stored choice accepted the earlier text keeps sending page views", async () => {
        localStorage.setItem(CONSENT, JSON.stringify({ choice: "accepted", v: 1 }));
        expect(readConsent()).toBe("accepted");
        await expectOnlyPageview();
    });

    it("a demo account", async () => {
        noteAccountMark({ is_internal: false, is_demo: true });
        await expectOnlyPageview();
    });

    it("a guest in another team", async () => {
        setGuestTeam(true);
        await expectOnlyPageview();
    });

    it.each([
        ["an internal account", () => noteAccountMark({ is_internal: true })],
        ["someone who switched sharing off", () => chooseConsent("rejected", "app")],
    ])("%s sends nothing at all", async (_who, become) => {
        become();
        posthog.capture.mockClear();
        await runAll();
        expect(sentNames()).toEqual([]);
    });
});

describe("the stored choice records which text was accepted", () => {
    const stored = () => JSON.parse(localStorage.getItem(CONSENT) ?? "null");

    beforeEach(() => localStorage.clear());

    it("the app's banner and Settings switch record the current text", () => {
        chooseConsent("accepted", "app");
        expect(stored()).toEqual({ choice: "accepted", v: 2 });
    });

    it("the marketing banner, which does not name these actions, does not", () => {
        chooseConsent("accepted");
        expect(stored()).toEqual({ choice: "accepted", v: 1 });
    });

    it("an accept on a marketing page keeps what the app already recorded", () => {
        chooseConsent("accepted", "app");
        chooseConsent("accepted", "marketing");
        expect(stored()).toEqual({ choice: "accepted", v: 2 });
    });

    it("off and on again in Settings moves an old acceptance to the current text", async () => {
        localStorage.setItem(CONSENT, JSON.stringify({ choice: "accepted", v: 1 }));
        chooseConsent("rejected", "app");
        chooseConsent("accepted", "app");
        await analytics.whenReady();
        posthog.capture.mockClear();
        await sendMessage(acked);
        expect(sentNames()).toEqual(["message_sent"]);
    });
});
