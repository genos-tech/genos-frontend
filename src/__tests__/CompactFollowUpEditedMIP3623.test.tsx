/**
 * MIP-3623: in the compact layout a grouped follow-up message has no author line, so an edited
 * one says "Edited" after its text, in the chat and in a thread.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";
import { ThreadMessageBubble } from "../features/chat/components/bubbles/ThreadMessageBubble";
import { en } from "../i18n/locales/en";

vi.mock("../components/messageBody/MessageBody", () => ({
    MessageBody: () => <div data-testid="body">the text</div>,
}));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: () => null,
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => <div /> }));
vi.mock("../components/ui/avatars/GenosAuthor", () => ({
    AuthorAvatar: () => <div />,
    AuthorName: () => <span>Ann</span>,
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

let style: "compact" | "bubble" = "compact";
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style }),
}));

afterEach(() => {
    cleanup();
    style = "compact";
});

type Over = { editedAt?: string | null };
const base = {
    messageId: 7,
    content: [{ type: "paragraph", content: [{ type: "text", text: "hi", styles: {} }] }],
    numReplies: 0,
    taskId: null,
    reactions: [],
    sender: { userId: "u2", userName: "Ann", isSystemUser: false },
    tsSent: "2026-07-20T09:12:00Z",
    tsUpdated: "2026-07-20T09:12:00Z",
};
const myself = { userId: "u1", teamId: "t1" } as never;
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
    myself,
};

const main = (isSimpleBubble: boolean, over: Over) => (
    <CssVarsProvider>
        <MessageBubble
            {...stores}
            chat={{ chatId: "ch", chatType: 1, chatName: "Ann", messages: [] } as never}
            isSimpleBubble={isSimpleBubble}
            message={{ ...base, messageIdWithChatId: "ch#7", ...over } as never}
            usePM={{} as never}
            useTM={{} as never}
        />
    </CssVarsProvider>
);
const thread = (isSimpleBubble: boolean, over: Over) => (
    <CssVarsProvider>
        <ThreadMessageBubble
            {...stores}
            currentMessageIndex={1}
            isSimpleBubble={isSimpleBubble}
            message={{ ...base, messageIdWithChatIdAndThreadId: "ch#t#7", ...over } as never}
            setTargetMessageIndex={vi.fn()}
            usePM={{} as never}
            useTM={{} as never}
            thread={
                { chatId: "ch", threadId: "t", chatType: 1, taskId: null, messages: [] } as never
            }
        />
    </CssVarsProvider>
);

const EDITED = "2026-07-20T10:00:00Z";
const word = () => screen.queryAllByText(new RegExp(en.chat.bubble.edited));

describe.each([
    ["MessageBubble", main],
    ["ThreadMessageBubble", thread],
] as const)("compact %s", (_name, make) => {
    it("says Edited after the text of an edited follow-up", () => {
        render(make(true, { editedAt: EDITED }));
        const mark = screen.getByText(en.chat.bubble.edited);
        expect(
            screen.getByTestId("body").compareDocumentPosition(mark) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it("adds nothing to a follow-up that was not edited", () => {
        render(make(true, { editedAt: null }));
        expect(word()).toHaveLength(0);
    });

    it("says it once, on the author line, for the first message of a run", () => {
        render(make(false, { editedAt: EDITED }));
        expect(word()).toHaveLength(1);
        expect(screen.queryByText(en.chat.bubble.edited)).toBeNull();
    });

    it("keeps the bubble look's follow-up as it is at rest", () => {
        style = "bubble";
        render(make(true, { editedAt: EDITED }));
        expect(word()).toHaveLength(0);
    });
});
