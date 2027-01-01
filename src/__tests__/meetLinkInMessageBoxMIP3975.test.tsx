/**
 * The Google Meet link is made from the message box's "/" menu (MIP-3975): offered in direct,
 * multi-person and group chats, put into the message at the cursor, never sent by itself.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { BlockNoteEditor, filterSuggestionItems } from "@blocknote/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BnChatEditor } from "../components/editors/bnChatEditor";
import { genosSlashItems } from "../components/editors/genos/genosSlashItems";
import { insertAtCursor } from "../components/editors/utils/insertAtCursor";
import { sendChatMessage } from "../features/chat/services/sendChatMessage";
import { createEvent, deleteEvent, getEvent } from "../features/integrations/services/calendar";
import { redirectToOAuthConnect } from "../features/integrations/services/oauth";
import { en } from "../i18n/locales/en";
import { harness, lastEditor, typeInto } from "./helpers_composerHarness";

const menu = vi.hoisted(() => ({ slash: undefined as any }));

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
    GenosSuggestionMenus: (props: any) => {
        menu.slash = props.slash;
        return null;
    },
}));
vi.mock("../components/editors/genos/GenosToolbars", async () =>
    (await import("./helpers_composerHarness")).genosToolbarsMock()
);
vi.mock("../components/editors/blockNoteI18n", () => ({ useBlockNoteDictionary: () => ({}) }));
vi.mock("../components/editors/sub/EditorSendButton", async () =>
    (await import("./helpers_composerHarness")).sendButtonMock()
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
vi.mock("../features/chat/services/sendChatMessage", () => ({ sendChatMessage: vi.fn() }));
vi.mock("../features/integrations/services/calendar", () => ({
    createEvent: vi.fn(),
    deleteEvent: vi.fn(),
    getEvent: vi.fn(),
}));
vi.mock("../features/integrations/services/oauth", () => ({
    redirectToOAuthConnect: vi.fn(),
}));

const LINK = "https://meet.google.com/abc-defg-hij";
const myself = { userId: "u1", userName: "Me", userEmail: "me@x.io", avatarImgPath: "" } as any;
const chat = (chatId: string, chatType = 1, partner = "u2") =>
    ({ chatId, chatType, dmPartnerUser: { userId: partner } }) as any;

const props = (over: Record<string, unknown> = {}) =>
    ({
        myself,
        setMyself: vi.fn(),
        socket: { emit: vi.fn() },
        useTEM: { teamMembers: [], teamMemberProfiles: [] },
        useCM: { isSubChatVisible: false },
        chat: chat("chat-a"),
        setCurrentChat: vi.fn(),
        useUISM: {},
        numEditorLines: 1,
        setNumEditorLines: vi.fn(),
        ...over,
    }) as any;

const stored = (key: string) => {
    const raw = localStorage.getItem(`genos-editor-draft:v1:${key}`);
    return raw ? JSON.stringify(JSON.parse(raw)) : "";
};

const deferred = <T,>() => {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return { promise, resolve };
};

const flush = () =>
    act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
    });
const choose = async () => {
    act(() => {
        void menu.slash.onMeetLink();
    });
    await flush();
};

beforeEach(() => {
    harness.reset();
    localStorage.clear();
    vi.clearAllMocks();
    menu.slash = undefined;
    vi.mocked(createEvent).mockResolvedValue({ id: "e1", hangoutLink: LINK } as any);
    vi.mocked(deleteEvent).mockResolvedValue(true);
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("where the menu offers it", () => {
    it.each([
        ["a direct chat", chat("c", 1), true],
        ["a group chat", chat("c", 2, ""), true],
        ["a multi-person DM", chat("c", 4, ""), true],
        ["a project chat", chat("c", 3, ""), false],
        ["the chat with yourself", chat("c", 1, "u1"), false],
    ])("%s", (_name, target, offered) => {
        render(<BnChatEditor {...props({ chat: target })} />);
        expect(Boolean(menu.slash.onMeetLink)).toBe(offered);
    });

    it('is an entry of the "/" menu, found by meet, google and video', () => {
        const editor = BlockNoteEditor.create();
        const onMeet = vi.fn();
        const items = genosSlashItems("chat", editor, vi.fn(), onMeet);
        for (const query of ["meet", "google", "video"]) {
            const found = filterSuggestionItems(items, query);
            expect(
                found.map((i) => i.title),
                query
            ).toContain("Google Meet link");
        }
        items.find((i) => i.title === "Google Meet link")!.onItemClick();
        expect(onMeet).toHaveBeenCalledTimes(1);
        // One run per group: a second run of a name draws its label twice.
        const runs = items.map((i) => i.group).filter((g, i, all) => g !== all[i - 1]);
        expect(new Set(runs).size).toBe(runs.length);
    });

    it("is not an entry where no handler is given", () => {
        const items = genosSlashItems("chat", BlockNoteEditor.create(), vi.fn());
        expect(items.map((i) => i.title)).not.toContain("Google Meet link");
    });
});

describe("choosing it", () => {
    it("shows that the link is being made, keeps typed text, adds the link and sends nothing", async () => {
        const made = deferred<any>();
        vi.mocked(createEvent).mockReturnValue(made.promise);
        render(<BnChatEditor {...props()} />);
        await choose();
        expect(screen.getByText(en.chat.headers.quickMeetGenerating)).toBeTruthy();
        typeInto("typed while waiting");
        await act(async () => made.resolve({ id: "e1", hangoutLink: LINK }));
        await flush();

        const inserted = lastEditor().insertInlineContent.mock.calls[0][0] as any[];
        expect(inserted[0]).toEqual({ type: "link", href: LINK, content: LINK });
        expect(JSON.stringify(lastEditor().document)).toContain("typed while waiting");
        expect(screen.queryByText(en.chat.headers.quickMeetGenerating)).toBeNull();
        expect(deleteEvent).toHaveBeenCalledWith("tok", "e1");
        expect(sendChatMessage).not.toHaveBeenCalled();
    });

    it("asks once when chosen again while the link is being made", async () => {
        vi.mocked(createEvent).mockReturnValue(new Promise(() => {}));
        render(<BnChatEditor {...props()} />);
        await choose();
        await choose();
        expect(createEvent).toHaveBeenCalledTimes(1);
    });

    it("puts the link into the draft of the chat it was asked in, not of the one opened since", async () => {
        const made = deferred<any>();
        vi.mocked(createEvent).mockReturnValue(made.promise);
        const view = render(<BnChatEditor {...props()} />);
        await choose();
        view.rerender(<BnChatEditor {...props({ chat: chat("chat-b") })} />);
        expect(screen.queryByText(en.chat.headers.quickMeetGenerating)).toBeNull();
        await act(async () => made.resolve({ id: "e1", hangoutLink: LINK }));
        await flush();

        expect(stored("chat:1:chat-a")).toContain(LINK);
        expect(stored("chat:1:chat-b")).not.toContain(LINK);
        expect(JSON.stringify(lastEditor().document)).not.toContain(LINK);
        expect(lastEditor().insertInlineContent).not.toHaveBeenCalled();
    });

    it("stores the box as it is when chosen, for a chat left at once", async () => {
        const made = deferred<any>();
        vi.mocked(createEvent).mockReturnValue(made.promise);
        const view = render(<BnChatEditor {...props()} />);
        typeInto("typed just before");
        await choose();
        view.rerender(<BnChatEditor {...props({ chat: chat("chat-b") })} />);
        await act(async () => made.resolve({ id: "e1", hangoutLink: LINK }));
        await flush();

        expect(stored("chat:1:chat-a")).toContain("typed just before");
        expect(stored("chat:1:chat-a")).toContain(LINK);
    });

    it("waits for a link Google has not made yet", async () => {
        vi.useFakeTimers();
        vi.mocked(createEvent).mockResolvedValue({ id: "e1" } as any);
        vi.mocked(getEvent).mockResolvedValue({ id: "e1", hangoutLink: LINK } as any);
        render(<BnChatEditor {...props()} />);
        await choose();
        await act(async () => vi.advanceTimersByTimeAsync(1100));
        expect(lastEditor().insertInlineContent).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["google_not_connected", en.chat.headers.quickMeetNotConnected, null],
        ["calendar_scope_missing", en.chat.headers.quickMeetScopeMissing, "quickMeetGrant"],
        ["google_reauth_required", en.chat.headers.quickMeetReauth, "quickMeetReconnect"],
    ] as const)("says what is wrong: %s", async (answer, text, button) => {
        vi.mocked(createEvent).mockResolvedValue(answer);
        render(<BnChatEditor {...props()} />);
        await choose();
        expect(screen.getByText(text)).toBeTruthy();
        expect(lastEditor().insertInlineContent).not.toHaveBeenCalled();
        if (button) {
            fireEvent.click(screen.getByRole("button", { name: en.chat.headers[button] }));
            expect(redirectToOAuthConnect).toHaveBeenCalled();
        }
    });
});

describe("putting it at the cursor", () => {
    const content = [{ type: "link" as const, href: LINK, content: LINK }, " "];
    const make = (blocks: any[]) => BlockNoteEditor.create({ initialContent: blocks });
    const plain = (editor: BlockNoteEditor) => JSON.stringify(editor.document);

    it("lands where the cursor is", () => {
        const editor = make([{ type: "paragraph", content: "before after" }]);
        editor.setTextCursorPosition(editor.document[0], "start");
        const tiptap = editor._tiptapEditor;
        tiptap.commands.setTextSelection(tiptap.state.selection.from + "before ".length);
        insertAtCursor(editor, content);
        const parts = (editor.document[0].content as any[]).map(
            (c) => c.href ?? (c.text as string)
        );
        expect(parts).toEqual(["before ", LINK, " after"]);
    });

    it("keeps selected text", () => {
        const editor = make([{ type: "paragraph", content: "keep me" }]);
        editor.setTextCursorPosition(editor.document[0], "start");
        const tiptap = editor._tiptapEditor;
        const from = tiptap.state.selection.from;
        tiptap.commands.setTextSelection({ from, to: from + "keep me".length });
        insertAtCursor(editor, content);
        expect(plain(editor)).toContain("keep me");
        expect(plain(editor)).toContain(LINK);
    });

    it("goes under a block that holds no text", () => {
        const editor = make([{ type: "image", props: { url: "https://media/a.png" } }]);
        editor.setTextCursorPosition(editor.document[0], "start");
        insertAtCursor(editor, content);
        expect(editor.document[0].type).toBe("image");
        expect(plain(editor)).toContain(LINK);
    });
});
