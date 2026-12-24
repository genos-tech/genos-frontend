/**
 * MIP-3707: the "⌘+Click to open thread" hint of a message is for a mouse. A touch screen has
 * no hover and no ⌘, so neither a long press nor the focus or hover a tap leaves shows it.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";

vi.mock("../components/messageBody/MessageBody", () => ({
    MessageBody: () => <div data-testid="body">hi</div>,
}));
vi.mock("../features/chat/taskCards/TaskMessageCard", () => ({
    TaskMessageCard: () => <div data-testid="body">card</div>,
}));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: () => null,
}));
vi.mock("../features/chat/components/bubbles/BubbleUserName", () => ({
    BubbleUserName: () => null,
}));
vi.mock("../features/chat/components/bubbles/BubbleMoreMenu", () => ({
    BubbleMoreMenu: () => null,
}));
vi.mock("../components/ui/emoji/EmojiReaction", () => ({ EmojiReaction: () => null }));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style: "compact" }),
}));

const originalMatchMedia = window.matchMedia;
const screenWith = (hover: boolean) => {
    window.matchMedia = ((query: string) => ({
        matches: !hover && query === "(hover: none)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
    })) as typeof window.matchMedia;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.matchMedia = originalMatchMedia;
});

// A message in a DM, and a project chat's task card: each has its own hint.
const bubble = (chatType: 1 | 3) => {
    render(
        <CssVarsProvider>
            <MessageBubble
                chat={{ chatId: "ch", chatType, chatName: "Ann", messages: [] } as never}
                isFocused={false}
                isSimpleBubble={false}
                myself={{ userId: "u1", teamId: "t1" } as never}
                setEditTargetMessage={vi.fn()}
                setIsInEdit={vi.fn()}
                setMyself={vi.fn()}
                setTodoFromMessageBubble={vi.fn()}
                socket={null}
                useCM={{ flaggedMessages: [], setFlaggedMessages: vi.fn() } as never}
                usePM={{} as never}
                useTEM={{} as never}
                useTM={{} as never}
                useUISM={{} as never}
                variant="received"
                message={
                    {
                        messageId: 7,
                        messageIdWithChatId: "ch#7",
                        content: [{ type: "paragraph", content: [] }],
                        numReplies: 0,
                        taskId: chatType === 3 ? 42 : null,
                        reactions: [],
                        sender: { userId: "u2", userName: "Ann", isSystemUser: false },
                        tsSent: "2026-07-20T09:12:00Z",
                        tsUpdated: "2026-07-20T09:12:00Z",
                    } as never
                }
            />
        </CssVarsProvider>
    );
    return screen.getByTestId("body");
};
const wait = () => act(() => vi.advanceTimersByTimeAsync(3000));
const hint = () => screen.queryByRole("tooltip");

describe.each([
    ["a message", 1],
    ["a task card", 3],
] as const)("the hint of %s", (_, chatType) => {
    it("shows on hover with a mouse", async () => {
        screenWith(true);
        fireEvent.mouseOver(bubble(chatType));
        await wait();
        expect(hint()).toHaveTextContent("+Click to open thread");
    });

    it("does not show on a touch screen, by a long press or the hover a tap leaves", async () => {
        screenWith(false);
        const body = bubble(chatType);
        fireEvent.touchStart(body, { touches: [{ clientX: 1, clientY: 1 }] });
        await wait();
        fireEvent.touchEnd(body, { touches: [] });
        await wait();
        expect(hint()).toBeNull();
        fireEvent.mouseOver(body);
        fireEvent.focus(body);
        await wait();
        expect(hint()).toBeNull();
    });
});
