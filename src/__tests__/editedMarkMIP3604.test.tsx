/**
 * MIP-3604: a chat message reads "Edited" (a task card's header: "Updated") when its text
 * was changed, which is what the server's `editedAt` says. `tsUpdated` is the row's sync
 * stamp: it also moves for a reply or a task comment.
 *
 * Runs the v3 adapters into the real bubbles and the real author line.
 */
import type { ReactNode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    createCachedMessagesAdapter,
    v3MessageToLegacy,
    v3ThreadMessageToLegacy,
} from "../features/chat/adapters/v3ToLegacy";
import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";
import { ThreadMessageBubble } from "../features/chat/components/bubbles/ThreadMessageBubble";
import { ChannelKind, type Message } from "../types/channel";

vi.mock("../components/messageBody/MessageBody", () => ({ MessageBody: () => <div /> }));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: () => null,
}));
// The card that cannot be drawn live: the stored message, with its header, shows instead.
vi.mock("../features/chat/taskCards/TaskMessageCard", () => ({
    TaskMessageCard: ({ fallback }: { fallback: ReactNode }) => <>{fallback}</>,
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => <div /> }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

let style: "compact" | "bubble" = "compact";
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style }),
}));

afterEach(cleanup);

const SENT = "2026-11-15T09:12:00Z";
const LATER = "2026-11-15T09:30:00Z";

const message = (over: Partial<Message> = {}): Message => ({
    id: "m-1",
    channelId: "c-1",
    channelKind: ChannelKind.GM,
    sender: {
        userId: "u2",
        userName: "Ann",
        userEmail: "",
        avatarImgPath: "",
        isSystemUser: false,
    },
    seq: 7,
    body: [{ type: "paragraph", content: [{ type: "text", text: "hi", styles: {} }] }],
    bodyText: "hi",
    parentId: null,
    threadRootId: null,
    isThreadReply: false,
    replyCount: 0,
    reactions: [],
    mentions: [],
    attachments: [],
    metadata: {},
    taskId: null,
    displayId: null,
    taskStatus: null,
    editedAt: null,
    deletedAt: null,
    tsSent: SENT,
    tsUpdated: SENT,
    ...over,
});

/** Someone replied: the sync stamp moved, the text did not. */
const REPLIED = { replyCount: 1, tsUpdated: LATER };
const REWRITTEN = { editedAt: LATER, tsUpdated: LATER };

const stores = {
    setMyself: vi.fn(),
    setEditTargetMessage: vi.fn(),
    setIsInEdit: vi.fn(),
    setTodoFromMessageBubble: vi.fn(),
    socket: null,
    useCM: { flaggedMessages: [], setFlaggedMessages: vi.fn() } as never,
    useTEM: {} as never,
    useUISM: {} as never,
    variant: "received" as const,
    isFocused: false as const,
    isSimpleBubble: false,
    myself: { userId: "u1", teamId: "t1" } as never,
};

const showMain = (m: Message, chatType: number) =>
    render(
        <CssVarsProvider>
            <MessageBubble
                {...stores}
                chat={{ chatId: "c-1", chatType, chatName: "Team", messages: [] } as never}
                message={v3MessageToLegacy({ message: m, channelId: "c-1", chatType })}
                usePM={{} as never}
                useTM={{} as never}
            />
        </CssVarsProvider>
    );

const showThread = (m: Message, chatType: number) =>
    render(
        <CssVarsProvider>
            <ThreadMessageBubble
                {...stores}
                currentMessageIndex={0}
                setTargetMessageIndex={vi.fn()}
                thread={{ chatId: "c-1", threadId: "root", chatType, messages: [] } as never}
                usePM={{} as never}
                useTM={{} as never}
                message={v3ThreadMessageToLegacy({
                    message: m,
                    channelId: "c-1",
                    threadRootUuid: "root",
                    chatType,
                })}
            />
        </CssVarsProvider>
    );

const mark = () => screen.queryByText(/(Edited|Updated)/)?.textContent ?? "";

describe.each(["compact", "bubble"] as const)("the edited mark (%s)", (s) => {
    it.each([
        ["MessageBubble", showMain],
        ["ThreadMessageBubble", showThread],
    ] as const)("%s: a reply alone leaves the message unmarked", (_n, show) => {
        style = s;
        show(message(REPLIED), ChannelKind.GM);
        expect(screen.getByText("Ann")).toBeInTheDocument();
        expect(mark()).toBe("");
    });

    it.each([
        ["MessageBubble", showMain],
        ["ThreadMessageBubble", showThread],
    ] as const)("%s: changed text reads Edited", (_n, show) => {
        style = s;
        show(message(REWRITTEN), ChannelKind.GM);
        expect(mark()).toMatch(/ Edited$/);
    });
});

describe("a task card's header", () => {
    const card = (over: Partial<Message>) =>
        message({
            channelKind: ChannelKind.PM,
            taskId: 139,
            displayId: "TP-139",
            taskStatus: "Open",
            ...over,
        });

    it("is not marked by a task comment", () => {
        showMain(card(REPLIED), ChannelKind.PM);
        expect(screen.getByText("TP-139")).toBeInTheDocument();
        expect(mark()).toBe("");
    });

    it("reads Updated once the card's content was rewritten", () => {
        showMain(card(REWRITTEN), ChannelKind.PM);
        expect(screen.getByText("TP-139")).toBeInTheDocument();
        expect(mark()).toMatch(/Updated$/);
    });

    // The thread header names the task, so its first row says neither.
    it("says nothing more as the first row of the card's thread", () => {
        showThread(card(REWRITTEN), ChannelKind.PM);
        expect(mark()).toBe("");
    });
});

describe("the adapters", () => {
    it("carry editedAt for a chat row and a thread row", () => {
        const m = message(REWRITTEN);
        expect(v3MessageToLegacy({ message: m, channelId: "c-1", chatType: 2 }).editedAt).toBe(
            LATER
        );
        expect(
            v3ThreadMessageToLegacy({
                message: m,
                channelId: "c-1",
                threadRootUuid: "root",
                chatType: 2,
            }).editedAt
        ).toBe(LATER);
    });

    it("give the open chat the mark when an edit arrives for a row it already has", () => {
        const adapt = createCachedMessagesAdapter();
        const args = { channelId: "c-1", chatType: 2 };
        expect(adapt({ ...args, messages: [message()] })[0].editedAt).toBeNull();
        expect(adapt({ ...args, messages: [message(REWRITTEN)] })[0].editedAt).toBe(LATER);
    });
});
