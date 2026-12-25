/**
 * A send that fails gives its text back to the chat, thread or task it was written in, whatever
 * the box shows by then (MIP-3755). The boxes are reused from one chat to the next, so the text
 * used to land in the box of the chat opened while the send was in flight.
 *
 * The real composers on the fake editor of `helpers_composerHarness`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { cloneElement, useLayoutEffect } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BnChatEditor } from "../components/editors/bnChatEditor";
import { BnTaskCommentEditor } from "../components/editors/bnTaskCommentEditor";
import { BnThreadEditor } from "../components/editors/bnThreadEditor";
import { boxShowing } from "../components/editors/composer/unsentText";
import { sendChatMessage } from "../features/chat/services/sendChatMessage";
import { channelService } from "../services/channel/channelService";
import { emitRequestError } from "../services/requestErrorNotifier";
import { clearAllEditorDrafts } from "../utils/editorDraftStorage";
import { harness, lastEditor, para, pressChord, typeInto } from "./helpers_composerHarness";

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
vi.mock("../features/chat/services/sendChatMessage", () => ({ sendChatMessage: vi.fn() }));
vi.mock("../services/requestErrorNotifier", () => ({
    emitRequestError: vi.fn(),
    notifyActionError: vi.fn(),
}));

const flush = () =>
    act(async () => {
        for (let i = 0; i < 12; i += 1) await Promise.resolve();
    });

const storageKey = (key: string) => `genos-editor-draft:v1:${key}`;
const readStoredDraft = (key: string) => {
    const raw = localStorage.getItem(storageKey(key));
    return raw ? JSON.parse(raw) : null;
};
/** The non-empty lines of a body. */
const textsOf = (blocks: any[] | null) =>
    (blocks ?? []).map((b) => b.content?.map((c: any) => c.text).join("") ?? "").filter(Boolean);
const boxText = () => textsOf(lastEditor().document);

const myself = { userId: "u1", userName: "Me", userEmail: "me@x.io", avatarImgPath: "" } as any;
const useTEM = { teamMembers: [], teamMemberProfiles: [] } as any;
const emit = vi.fn();
const common = {
    myself,
    setMyself: vi.fn(),
    socket: { emit } as any,
    useTEM,
    useCM: { isSubChatVisible: false },
    useUISM: {},
    numEditorLines: 1,
    setNumEditorLines: vi.fn(),
    clearPendingFiles: vi.fn(),
};
const chatA = { chatId: "chat-a", chatType: 1 } as any;
const chatB = { chatId: "chat-b", chatType: 1 } as any;
const threadA = { chatId: "chat-a", chatType: 1, threadId: "t-1" } as any;
const threadB = { chatId: "chat-b", chatType: 1, threadId: "t-2" } as any;

const chatEditor = (chat: any) => (
    <BnChatEditor {...({ ...common, chat, setCurrentChat: vi.fn() } as any)} />
);
const threadEditor = (thread: any) => (
    <BnThreadEditor
        {...({
            ...common,
            thread,
            setCurrentThreadChat: vi.fn(),
            setCurrentChat: vi.fn(),
        } as any)}
    />
);

/** Sends stay in flight until the test fails or delivers them, oldest first. */
let inFlight: { fail: () => void; deliver: () => void }[] = [];
const holdChatSend = () =>
    vi.mocked(sendChatMessage).mockImplementation(
        () =>
            new Promise<boolean>((resolve) => {
                inFlight.push({ fail: () => resolve(false), deliver: () => resolve(true) });
            })
    );
const holdThreadSend = () =>
    vi.spyOn(channelService, "send").mockImplementation(
        () =>
            new Promise((resolve, reject) => {
                inFlight.push({
                    fail: () => reject(new Error("ack timed out")),
                    deliver: () => resolve({ id: "m" } as any),
                });
            })
    );
const fail = async (which = 0) => {
    await act(async () => inFlight[which].fail());
    await flush();
};
const send = async (text: string) => {
    typeInto(text);
    await pressChord({ metaKey: true });
    await flush();
};

beforeEach(() => {
    harness.reset();
    localStorage.clear();
    inFlight = [];
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe.each([
    {
        name: "chat box",
        hold: holdChatSend,
        box: chatEditor,
        a: chatA,
        b: chatB,
        keyA: "chat:1:chat-a",
        keyB: "chat:1:chat-b",
    },
    {
        name: "thread box",
        hold: holdThreadSend,
        box: threadEditor,
        a: threadA,
        b: threadB,
        keyA: "thread:1:chat-a:t-1",
        keyB: "thread:1:chat-b:t-2",
    },
])("$name", ({ hold, box, a, b, keyA, keyB }) => {
    beforeEach(() => {
        hold();
    });

    it("keeps a failed send out of the box opened meanwhile, and in its own draft", async () => {
        const view = render(box(a));
        await send("only for A");
        view.rerender(box(b));
        await fail();

        expect(boxText()).toEqual([]);
        expect(readStoredDraft(keyB)).toBeNull();
        expect(textsOf(readStoredDraft(keyA))).toEqual(["only for A"]);
        view.rerender(box(a));
        expect(boxText()).toEqual(["only for A"]);
    });

    it("leaves what was written in the other box alone", async () => {
        const view = render(box(a));
        await send("only for A");
        view.rerender(box(b));
        typeInto("for B");
        await fail();

        expect(boxText()).toEqual(["for B"]);
        expect(textsOf(readStoredDraft(keyA))).toEqual(["only for A"]);
    });

    it("puts it back in the box when the writer has come back before the answer", async () => {
        const view = render(box(a));
        await send("only for A");
        view.rerender(box(b));
        view.rerender(box(a));
        await fail();

        expect(boxText()).toEqual(["only for A"]);
    });

    it("reaches the box that was closed and opened again meanwhile", async () => {
        // Editing a message, or leaving the chat and coming back, makes a new box.
        const view = render(box(a));
        await send("only for A");
        view.unmount();
        render(box(a));
        await fail();

        expect(boxText()).toEqual(["only for A"]);
        expect(textsOf(readStoredDraft(keyA))).toEqual(["only for A"]);
    });

    it("keeps it in the draft when no box is open", async () => {
        const view = render(box(a));
        await send("only for A");
        view.unmount();
        await fail();

        expect(textsOf(readStoredDraft(keyA))).toEqual(["only for A"]);
    });

    it("keeps it even when the writer moves on right after it came back", async () => {
        const view = render(box(a));
        await send("only for A");
        await fail();
        // Inside the draft's 400 ms wait.
        view.rerender(box(b));

        expect(textsOf(readStoredDraft(keyA))).toEqual(["only for A"]);
    });

    it("goes in front of what was typed since", async () => {
        render(box(a));
        await send("first");
        typeInto("second");
        await fail();

        expect(boxText()).toEqual(["first", "second"]);
    });

    it("keeps two failed sends in the order they were written", async () => {
        render(box(a));
        await send("one");
        await send("two");
        typeInto("three");
        await fail(0);
        await fail(1);

        expect(boxText()).toEqual(["one", "two", "three"]);
    });

    it("keeps that order when the later send fails first, away from its box", async () => {
        const view = render(box(a));
        await send("one");
        await send("two");
        view.rerender(box(b));
        await fail(1);
        await fail(0);

        expect(textsOf(readStoredDraft(keyA))).toEqual(["one", "two"]);
        expect(boxText()).toEqual([]);
    });

    it("reaches the other box of the same chat when the newer one is closed", async () => {
        const view = render(box(a));
        await send("only for A");
        const second = render(box(a));
        second.unmount();
        await fail();

        expect(textsOf(harness.editors[0].document)).toEqual(["only for A"]);
        view.unmount();
    });

    it("stores it under its own draft when the answer lands as the box is moving on", async () => {
        // A layout effect runs after the render for the other chat and before its draft loads.
        const Late = () => {
            useLayoutEffect(() => {
                boxShowing(keyA)!([para("only for A")]);
            }, []);
            return null;
        };
        const view = render(<>{box(a)}</>);
        view.rerender(
            <>
                {box(b)}
                <Late />
            </>
        );
        await act(() => new Promise((done) => setTimeout(done, 450)));

        expect(textsOf(readStoredDraft(keyA))).toEqual(["only for A"]);
        expect(readStoredDraft(keyB)).toBeNull();
        expect(boxText()).toEqual([]);
    });

    it("writes nothing back once the drafts have been cleared by a sign-out", async () => {
        const view = render(box(a));
        await send("only for A");
        view.unmount();
        clearAllEditorDrafts();
        await fail();

        expect(readStoredDraft(keyA)).toBeNull();
    });

    it("keeps an upload still running in the box", async () => {
        render(box(a));
        await send("first");
        // The block BlockNote inserts for a dropped picture, before its address has come.
        lastEditor().document = [{ id: "pic", type: "image", props: { url: "" } }];
        await fail();

        expect(lastEditor().document.map((block: any) => block.type)).toEqual([
            "paragraph",
            "image",
        ]);
    });

    it("gives back nothing after a delivered send", async () => {
        const view = render(box(a));
        await send("only for A");
        view.rerender(box(b));
        await act(async () => inFlight[0].deliver());
        await flush();

        expect(boxText()).toEqual([]);
        expect(readStoredDraft(keyA)).toBeNull();
    });
});

describe("thread box: 'also send to the chat'", () => {
    const tick = () => screen.getByRole("checkbox") as HTMLInputElement;

    it("leaves the other thread's tick alone when this one's send fails", async () => {
        holdThreadSend();
        const view = render(threadEditor(threadA));
        fireEvent.click(tick());
        await send("only for A");
        view.rerender(threadEditor(threadB));
        fireEvent.click(tick());
        await fail();

        expect(tick().checked).toBe(true);
    });
});

describe("task comment box", () => {
    const task = (id: number) =>
        ({
            id,
            displayId: `PRJ-${id}`,
            project: { projectId: 7, projectName: "Proj", isPrivate: true },
        }) as any;
    const useTM = { setIsTaskCommentUpdated: vi.fn() };
    const setTaskComments = vi.fn();
    const box = (id: number, taskComments: any[] = []) => (
        <BnTaskCommentEditor
            {...({
                ...common,
                task: task(id),
                taskComments,
                setTaskComments,
                setTaskUpdated: vi.fn(),
                taskCommentLines: 0,
                setTaskCommentLines: vi.fn(),
                useTM,
            } as any)}
        />
    );
    /** The sockets service's answer for a write genos-api did not take. */
    const notSaved = async () => {
        const ack = emit.mock.calls.find(([event]) => event === "task_comment")![2];
        await act(async () => ack({ ok: false, error: "refused" }));
        await flush();
    };

    it("puts a comment that was not saved back in the box, with a toast", async () => {
        const view = render(box(1));
        await send("a comment");
        const optimistic = setTaskComments.mock.calls[0][0][0];
        view.rerender(box(1, [optimistic]));
        await notSaved();

        expect(boxText()).toEqual(["a comment"]);
        expect(setTaskComments).toHaveBeenLastCalledWith([]);
        expect(emitRequestError).toHaveBeenCalledWith("messageSendFailed");
    });

    it("leaves the comment list alone once its box has gone", async () => {
        const view = render(box(1));
        await send("a comment");
        const optimistic = setTaskComments.mock.calls[0][0][0];
        view.rerender(box(1, [optimistic]));
        view.unmount();
        setTaskComments.mockClear();
        await notSaved();

        expect(setTaskComments).not.toHaveBeenCalled();
    });

    it("keeps it with its own task when another task is open by then", async () => {
        const view = render(box(1));
        await send("for task one");
        view.rerender(box(2));
        await notSaved();

        expect(boxText()).toEqual([]);
        expect(textsOf(readStoredDraft("task-comment:1"))).toEqual(["for task one"]);
        expect(readStoredDraft("task-comment:2")).toBeNull();
    });
});

describe.each([
    {
        name: "chat box",
        box: chatEditor,
        a: chatA,
        b: chatB,
        keyA: "chat:1:chat-a",
        keyB: "chat:1:chat-b",
    },
    {
        name: "thread box",
        box: threadEditor,
        a: threadA,
        b: threadB,
        keyA: "thread:1:chat-a:t-1",
        keyB: "thread:1:chat-b:t-2",
    },
])("$name: a dropped file still uploading (MIP-3773)", ({ box, a, b, keyA, keyB }) => {
    let uploaded: (url: string) => void;
    beforeEach(() => {
        vi.spyOn(channelService, "uploadInlineFile").mockImplementation(
            () => new Promise<string>((resolve) => (uploaded = resolve))
        );
    });
    const files = [new File(["x"], "a.txt", { type: "text/plain" })];
    const drop = async (view: ReturnType<typeof render>, chat: any) => {
        await act(async () => view.rerender(cloneElement(box(chat), { pendingFiles: files })));
        await flush();
    };
    const arrive = async () => {
        await act(async () => uploaded("https://media/a.txt"));
        await flush();
    };
    const filesOf = (blocks: any[] | null) =>
        (blocks ?? []).filter((x) => x.type === "file").map((x) => x.props.name);

    it("goes to the draft it was dropped on, not the box opened meanwhile", async () => {
        const view = render(box(a));
        await drop(view, a);
        view.rerender(box(b));
        typeInto("for B");
        await arrive();

        expect(filesOf(lastEditor().document)).toEqual([]);
        expect(filesOf(readStoredDraft(keyB))).toEqual([]);
        expect(filesOf(readStoredDraft(keyA))).toEqual(["a.txt"]);
        view.rerender(box(a));
        expect(filesOf(lastEditor().document)).toEqual(["a.txt"]);
    });

    it("lands in the box when its chat is on screen again, after what was written", async () => {
        const view = render(box(a));
        await drop(view, a);
        view.unmount();
        render(box(a));
        typeInto("see this");
        await arrive();

        expect(boxText()[0]).toBe("see this");
        expect(filesOf(lastEditor().document)).toEqual(["a.txt"]);
        expect(filesOf(readStoredDraft(keyA))).toEqual(["a.txt"]);
    });

    it("is kept in the draft when no box is open", async () => {
        const view = render(box(a));
        await drop(view, a);
        view.unmount();
        await arrive();

        expect(filesOf(readStoredDraft(keyA))).toEqual(["a.txt"]);
    });

    it("is not written back after the drafts are cleared (sign-out)", async () => {
        const view = render(box(a));
        await drop(view, a);
        view.unmount();
        clearAllEditorDrafts();
        await arrive();

        expect(readStoredDraft(keyA)).toBeNull();
    });
});
