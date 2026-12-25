/**
 * MIP-3694: when the server's content filter does not take a text, one line under the box says why
 * and the text stays.
 *
 * The composers are mounted over the BlockNote seam of `helpers_composerHarness.tsx`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BnChatEditor } from "../components/editors/bnChatEditor";
import { BnTaskCommentEditor } from "../components/editors/bnTaskCommentEditor";
import { BnThreadEditor } from "../components/editors/bnThreadEditor";
import { BnUpdateEditor } from "../components/editors/bnUpdateEditor";
import { BnUpdateTaskCommentEditor } from "../components/editors/bnUpdateTaskCommentEditor";
import { sendChatMessage } from "../features/chat/services/sendChatMessage";
import { answerAgentQuestion } from "../features/inbox/services/agentQuestions";
import {
    CommentRefusedError,
    guardThreadStore,
} from "../features/safety/filterLine/commentFilter";
import { forgetFilterLines, getFilterLine } from "../features/safety/filterLine/filterLineStore";
import { filterLineText } from "../features/safety/filterLine/filterLineText";
import { refusalFrom, refusalOf, withRefusal } from "../features/safety/filterLine/textRefusal";
import { wasRefusedFile } from "../features/safety/filterLine/uploadRefusals";
import { uploadTaskAttachments } from "../features/tasks/services/uploadTaskAttachments";
import * as api from "../services/api";
import { channelService } from "../services/channel/channelService";
import { emitRequestError, notifyActionError } from "../services/requestErrorNotifier";
import { harness, lastEditor, para, pressChord, typeInto } from "./helpers_composerHarness";
import { setSafetySwitch } from "./helpers/safetySwitch";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("@mui/joy/styles", async (original) => ({
    ...(await original<typeof import("@mui/joy/styles")>()),
    useColorScheme: () => ({ mode: "light" }),
}));
vi.mock("@blocknote/mantine", async () =>
    (await import("./helpers_composerHarness")).blockNoteMantineMock()
);
vi.mock("../components/editors/genos/useGenosEditor", async () =>
    (await import("./helpers_composerHarness")).useGenosEditorMock()
);
vi.mock("../components/editors/genos/genosSchema", () => ({ useGenosSchema: () => ({}) }));
vi.mock("../components/editors/genos/GenosSuggestionMenus", () => ({
    GenosSuggestionMenus: () => null,
}));
vi.mock("../components/editors/genos/GenosToolbars", async () =>
    (await import("./helpers_composerHarness")).genosToolbarsMock()
);
vi.mock("../components/editors/blockNoteI18n", () => ({ useBlockNoteDictionary: () => ({}) }));
vi.mock("../components/editors/sub/EditorSendButton", async () =>
    (await import("./helpers_composerHarness")).sendButtonMock()
);
vi.mock("../components/ui/feedback/FileUploadProgress", async () =>
    (await import("./helpers_composerHarness")).uploadChromeMock()
);
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/gif/GifPicker", () => ({ GifPicker: () => null }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: [] }),
}));
vi.mock("../hooks/common/UrlLinkModalContext", () => ({ useUrlLinkModal: () => null }));
vi.mock("../hooks/common/useAnchorClickIntercept", () => ({ useAnchorClickIntercept: () => {} }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../services/uploadLimit", () => ({
    resolveUploadLimitBytes: vi.fn(async () => 1024),
    invalidateUploadLimit: vi.fn(),
}));
vi.mock("../features/tasks/services/taskEvents", () => ({ emitTaskTouched: vi.fn() }));
vi.mock("../features/chat/services/sendChatMessage", () => ({ sendChatMessage: vi.fn() }));
vi.mock("../services/requestErrorNotifier", () => ({
    emitRequestError: vi.fn(),
    notifyActionError: vi.fn(),
}));

const flush = () =>
    act(async () => {
        for (let i = 0; i < 12; i += 1) await Promise.resolve();
    });

const draftKey = (key: string) => `genos-editor-draft:v1:${key}`;
const readStoredDraft = (key: string) => {
    const raw = localStorage.getItem(draftKey(key));
    return raw ? JSON.parse(raw) : null;
};
const textsOf = (blocks: any[]) =>
    blocks.map((b) => b.content?.map((c: any) => c.text).join("") ?? "");

const myself = { userId: "u1", userName: "Me", userEmail: "me@x.io", teamId: "team-1" } as any;
const useTEM = { teamMembers: [], teamMemberProfiles: [] } as any;
const chatA = { chatId: "chat-a", chatType: 1 } as any;
const chatB = { chatId: "chat-b", chatType: 1 } as any;
const threadA = { chatId: "chat-a", chatType: 1, threadId: "t-1" } as any;
const task = {
    id: 42,
    displayId: "PRJ-42",
    project: { projectId: 7, projectName: "Proj", isPrivate: true },
} as any;

const WORD = { code: "filter_word", error: "…", found: "badword" };
const refusedError = () => withRefusal(new Error("422"), WORD);

const emit = vi.fn();
const socket = { emit } as any;
const setIsInEdit = vi.fn();

const common = {
    myself,
    setMyself: vi.fn(),
    socket,
    useTEM,
    useCM: { isSubChatVisible: false },
    useUISM: {},
    numEditorLines: 1,
    setNumEditorLines: vi.fn(),
    clearPendingFiles: vi.fn(),
};

const chatEditor = (over: Record<string, unknown> = {}) => (
    <BnChatEditor {...({ ...common, chat: chatA, setCurrentChat: vi.fn(), ...over } as any)} />
);

const sendButton = () => screen.getByTestId("send") as HTMLButtonElement;
const line = () => screen.queryByTestId("filter-line");
const lineText = () => line()?.textContent ?? "";

/** The chat composer's send, refused by the filter. `beforeAnswer` runs while it is in flight. */
const refuseChatSend = (beforeAnswer?: () => void) => {
    vi.mocked(sendChatMessage).mockImplementation(async ({ onRefused }: any) => {
        await Promise.resolve();
        beforeAnswer?.();
        onRefused(refusalFrom(WORD));
        return false;
    });
};

beforeEach(() => {
    harness.reset();
    localStorage.clear();
    forgetFilterLines();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    setSafetySwitch(true);
});
afterEach(() => vi.restoreAllMocks());

describe("reading a refusal", () => {
    it("knows the three codes and nothing else", () => {
        expect(refusalFrom({ code: "filter_link", found: "x.test" })).toEqual({
            kind: "link",
            found: "x.test",
        });
        expect(refusalFrom({ code: "filter_file" })).toEqual({ kind: "file" });
        expect(refusalFrom(WORD)).toEqual({ kind: "word", found: "badword" });
        for (const other of [
            null,
            undefined,
            "no",
            {},
            { code: "too_long" },
            { code: "toString" },
        ])
            expect(refusalFrom(other)).toBeNull();
    });

    it("keeps what was found off the error object", () => {
        const error = refusedError();
        expect(refusalOf(error)).toEqual({ kind: "word", found: "badword" });
        expect(JSON.stringify(error) + Object.keys(error).join()).not.toContain("badword");
    });

    it("says which of the three it was", () => {
        const say = (kind: "link" | "file" | "word", action: "send" | "save" | "add") =>
            filterLineText({ refusal: { kind }, action });
        expect(say("link", "send")).toBe("Not sent: a known scam link");
        expect(say("file", "add")).toBe("Not added: a dangerous file");
        expect(say("word", "save")).toBe("Not saved: a word that isn't allowed");
    });
});

describe("chat composer", () => {
    it("puts the text back and says why", async () => {
        refuseChatSend();
        render(chatEditor());
        typeInto("a badword here");
        fireEvent.click(sendButton());
        await flush();

        expect(textsOf(lastEditor().document)).toEqual(["a badword here"]);
        expect(lineText()).toBe("Not sent: a word that isn't allowed “badword”");
        expect(line()?.getAttribute("role")).toBe("alert");
        expect(emitRequestError).not.toHaveBeenCalled();
    });

    it("keeps what was typed while the answer was on its way, after the refused text", async () => {
        refuseChatSend(() => lastEditor().type("next one"));
        render(chatEditor());
        typeInto("first badword");
        fireEvent.click(sendButton());
        await flush();

        expect(textsOf(lastEditor().document)).toEqual(["first badword", "next one"]);
    });

    it("leaves the text in its own chat's draft when the writer has moved on", async () => {
        let answer!: () => void;
        vi.mocked(sendChatMessage).mockImplementation(async ({ onRefused }: any) => {
            await new Promise<void>((resolve) => (answer = resolve));
            onRefused(refusalFrom(WORD));
            return false;
        });
        const view = render(chatEditor());
        typeInto("a badword here");
        fireEvent.click(sendButton());
        view.rerender(chatEditor({ chat: chatB }));
        await act(async () => answer());
        await flush();

        expect(textsOf(readStoredDraft("chat:1:chat-a"))).toEqual(["a badword here"]);
        expect(textsOf(lastEditor().document)).not.toContain("a badword here");
        expect(line()).toBeNull();
        expect(emitRequestError).toHaveBeenCalledWith(
            "serverMessage",
            "Not sent: a word that isn't allowed “badword”"
        );
        view.rerender(chatEditor({ chat: chatA }));
        expect(line()).not.toBeNull();
    });

    it("drops the line when the box is emptied", async () => {
        refuseChatSend();
        render(chatEditor());
        typeInto("a badword here");
        fireEvent.click(sendButton());
        await flush();
        typeInto("");
        expect(line()).toBeNull();
    });

    it("drops the line at the next send", async () => {
        refuseChatSend();
        render(chatEditor());
        typeInto("a badword here");
        fireEvent.click(sendButton());
        await flush();
        vi.mocked(sendChatMessage).mockResolvedValue(true);
        typeInto("fine now");
        expect(line()).not.toBeNull();
        fireEvent.click(sendButton());
        await flush();
        expect(line()).toBeNull();
    });
});

describe("thread composer", () => {
    it("puts the reply back, with no 'try again' toast", async () => {
        vi.spyOn(channelService, "send").mockRejectedValue(refusedError());
        render(
            <BnThreadEditor
                {...({
                    ...common,
                    thread: threadA,
                    setCurrentThreadChat: vi.fn(),
                    setCurrentChat: vi.fn(),
                } as any)}
            />
        );
        typeInto("a badword here");
        fireEvent.click(sendButton());
        await flush();

        expect(textsOf(lastEditor().document)).toEqual(["a badword here"]);
        expect(lineText()).toContain("Not sent: a word that isn't allowed");
        expect(emitRequestError).not.toHaveBeenCalled();
    });
});

describe("editing a message", () => {
    const message = {
        content: [para("original", "blk-1"), para("", "blk-2")],
        messageIdWithChatId: "chat-a:7",
    } as any;
    const mount = () =>
        render(
            <BnUpdateEditor
                {...({ ...common, chat: chatA, message, isInEdit: true, setIsInEdit } as any)}
            />
        );
    const save = () => screen.getByText("Save").closest("button") as HTMLButtonElement;

    it("stays open with the new text when the server does not take it", async () => {
        const edit = vi.spyOn(channelService, "edit").mockRejectedValue(refusedError());
        mount();
        typeInto("edited badword");
        fireEvent.click(save());
        await flush();

        expect(edit).toHaveBeenCalledTimes(1);
        expect(setIsInEdit).not.toHaveBeenCalled();
        expect(textsOf(lastEditor().document)[0]).toBe("edited badword");
        expect(lineText()).toContain("Not saved: a word that isn't allowed");
        expect(notifyActionError).not.toHaveBeenCalled();
    });

    it("closes once the server has taken it", async () => {
        let answer!: (v: any) => void;
        vi.spyOn(channelService, "edit").mockReturnValue(
            new Promise((resolve) => (answer = resolve))
        );
        mount();
        typeInto("edited");
        // Kept from before the click: a spinner takes the word's place while it waits.
        const button = save();
        fireEvent.click(button);
        expect(setIsInEdit).not.toHaveBeenCalled();
        expect(button.disabled).toBe(true);
        await act(async () => answer({ id: "m" }));
        expect(setIsInEdit).toHaveBeenCalledWith(false);
    });

    it("with the switch off closes at once, as before", () => {
        setSafetySwitch(false);
        vi.spyOn(channelService, "edit").mockReturnValue(new Promise(() => {}));
        mount();
        typeInto("edited");
        fireEvent.click(save());
        expect(setIsInEdit).toHaveBeenCalledWith(false);
    });
});

describe("task comments", () => {
    const setTaskComments = vi.fn();
    const props = {
        ...common,
        task,
        setTaskUpdated: vi.fn(),
        taskComments: [{ commentId: 1 }],
        setTaskComments,
        taskCommentLines: 99,
        setTaskCommentLines: vi.fn(),
        useTM: { setIsTaskCommentUpdated: vi.fn() },
        uploadChannelId: "pm-channel",
    } as any;
    const refusedAck = { ok: false, error: "refused", refusal: WORD };

    it("gives a refused comment back and takes its row out of the list", async () => {
        const view = render(<BnTaskCommentEditor {...props} />);
        typeInto("a badword here");
        fireEvent.click(sendButton());
        const added = setTaskComments.mock.calls[0][0];
        view.rerender(<BnTaskCommentEditor {...props} taskComments={added} />);
        await act(async () => emit.mock.calls[0][2](refusedAck));
        await flush();

        expect(setTaskComments.mock.calls[1][0]).toEqual([{ commentId: 1 }]);
        expect(textsOf(lastEditor().document)).toEqual(["a badword here"]);
        expect(lineText()).toContain("Not sent: a word that isn't allowed");
    });

    it("keeps a refused comment edit open", async () => {
        render(
            <BnUpdateTaskCommentEditor
                {...({
                    ...common,
                    projectId: 7,
                    projectName: "Proj",
                    taskId: 42,
                    taskDisplayId: "PRJ-42",
                    isPrivate: true,
                    taskCommentLines: 1,
                    setTaskCommentLines: vi.fn(),
                    targetComment: { commentId: 5, commentBody: [para("old", "blk-1")] },
                    isInEdit: true,
                    setIsInEdit,
                    useTM: { setIsTaskCommentUpdated: vi.fn() },
                } as any)}
            />
        );
        typeInto("new badword");
        await pressChord({ metaKey: true });
        await act(async () => emit.mock.calls[0][2](refusedAck));
        await flush();

        expect(setIsInEdit).not.toHaveBeenCalled();
        expect(lineText()).toContain("Not saved: a word that isn't allowed");
    });
});

describe("a refused file", () => {
    it("is named on the line and its empty block goes", async () => {
        vi.spyOn(channelService, "uploadInlineFile").mockRejectedValue(
            withRefusal(new Error("422"), { code: "filter_file" })
        );
        render(chatEditor());
        const editor = lastEditor() as any;
        editor.getBlock = vi.fn(() => ({ id: "file-block" }));
        editor.removeBlocks = vi.fn();
        const file = new File(["x"], "setup.exe");
        await act(async () => {
            await editor.options.uploadFile(file, "file-block").catch(() => {});
        });

        expect(editor.removeBlocks).toHaveBeenCalledWith(["file-block"]);
        expect(lineText()).toBe("Not added: a dangerous file “setup.exe”");
    });

    it("does not stop the other files of a task", async () => {
        const fetchMock = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValueOnce({
                ok: false,
                status: 422,
                json: async () => ({ code: "filter_file", error: "…" }),
            } as any)
            .mockResolvedValueOnce({
                ok: true,
                status: 200,
                json: async () => ({ attachmentId: 9, taskAttachmentUrl: "/a/b.pdf" }),
            } as any);
        const bad = new File(["x"], "setup.exe");
        const good = new File(["x"], "b.pdf");

        const done = await uploadTaskAttachments(
            42,
            [
                { attachment_id: -1, file: bad },
                { attachment_id: -2, file: good },
            ] as any,
            "tok"
        );

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(done.map((a: any) => a.attachmentId)).toEqual([9]);
        expect(wasRefusedFile(bad)).toBe(true);
        expect(wasRefusedFile(good)).toBe(false);
        expect(emitRequestError).toHaveBeenCalledWith(
            "serverMessage",
            "Not added: a dangerous file “setup.exe”"
        );
    });
});

describe("a cropped photo that cannot be processed", () => {
    it("is refused like a file the filter did not take", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
            ok: false,
            status: 422,
            json: async () => ({ code: "picture_cropped", error: "…" }),
        } as any);
        const photo = new File(["x"], "IMG_1.heic");

        const done = await uploadTaskAttachments(
            42,
            [{ attachment_id: -1, file: photo }] as any,
            "tok"
        );

        expect(done).toEqual([]);
        expect(wasRefusedFile(photo)).toBe(true);
        expect(emitRequestError).toHaveBeenCalledWith(
            "serverMessage",
            "Not added: a cropped photo that can't be processed (save it as a JPEG first) “IMG_1.heic”"
        );
    });
});

describe("comments in a note", () => {
    const body = [para("a badword here", "c-1")];
    const makeStore = () => {
        const writes = {
            createThread: vi.fn(async (_o: any) => "thread"),
            addComment: vi.fn(async (_o: any) => "comment"),
            updateComment: vi.fn(async (_o: any) => "updated"),
        };
        const store = guardThreadStore({ ...writes }, () => ({
            accessToken: "tok",
            teamId: "team-1",
        }));
        return { store, writes };
    };
    const answer422 = () =>
        vi.spyOn(axios, "post").mockRejectedValue({
            isAxiosError: true,
            response: { status: 422, data: WORD },
        });

    it("with the switch off writes at once and asks nothing", () => {
        setSafetySwitch(false);
        const post = vi.spyOn(axios, "post");
        const { store, writes } = makeStore();
        void store.addComment({ comment: { body } });
        expect(writes.addComment).toHaveBeenCalledTimes(1);
        expect(post).not.toHaveBeenCalled();
    });

    it("does not write a refused comment, and says why at its box", async () => {
        const post = answer422();
        const { store, writes } = makeStore();
        await expect(store.createThread({ initialComment: { body } })).rejects.toBeInstanceOf(
            CommentRefusedError
        );
        expect(writes.createThread).not.toHaveBeenCalled();
        expect(post.mock.calls[0][0]).toContain("/api/v3/text-check/");
        expect(post.mock.calls[0][1]).toEqual({ teamId: "team-1", body });
        expect(getFilterLine("comment-block:c-1")).toEqual({
            refusal: { kind: "word", found: "badword" },
            action: "send",
        });

        await expect(store.updateComment({ comment: { body } })).rejects.toBeInstanceOf(
            CommentRefusedError
        );
        expect(getFilterLine("comment-block:c-1")?.action).toBe("save");
    });

    it("writes the comment when the check itself fails", async () => {
        vi.spyOn(axios, "post").mockRejectedValue(new Error("offline"));
        const { store, writes } = makeStore();
        await expect(store.addComment({ comment: { body } })).resolves.toBe("comment");
        expect(writes.addComment).toHaveBeenCalledTimes(1);
    });
});

describe("the answer to an agent's question", () => {
    const answer = () =>
        answerAgentQuestion("tok", "team-1", { taskId: 42, commentId: 3 } as any, {
            answerText: "Tuesday, badword",
        });
    const failWith = (status: number, data: unknown) => ({
        isAxiosError: true,
        response: { status, data },
    });

    it("asks why after the API's bare refusal", async () => {
        vi.spyOn(api, "authApi").mockReturnValue({
            post: vi.fn().mockRejectedValue(failWith(400, { error: "Not sent: …" })),
        } as any);
        const check = vi.spyOn(axios, "post").mockRejectedValue(failWith(422, WORD));

        await expect(answer()).resolves.toEqual({
            kind: "failed",
            refusal: { kind: "word", found: "badword" },
        });
        expect(check.mock.calls[0][1]).toEqual({ teamId: "team-1", body: "Tuesday, badword" });
    });

    it("with the switch off asks nothing", async () => {
        setSafetySwitch(false);
        vi.spyOn(api, "authApi").mockReturnValue({
            post: vi.fn().mockRejectedValue(failWith(400, { error: "no" })),
        } as any);
        const check = vi.spyOn(axios, "post");

        await expect(answer()).resolves.toEqual({ kind: "failed" });
        expect(check).not.toHaveBeenCalled();
    });
});
