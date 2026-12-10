import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useReadStatusManagement } from "../features/chat/hooks/useReadStatusManagement";
import type { ChatProps, MessageProps } from "../types/chat";

/**
 * The read cursor under the project chat's card filter (MIP-3053). Positions are read in the
 * FILTERED view; seeing the view's last card reads the whole chat, because someone who filtered to
 * what they care about has not chosen to leave the rest unread (the badge would never clear).
 */

const markRead = vi.fn<(channel: string, message: string, root?: string) => Promise<void>>();
vi.mock("../services/channel/channelService", () => ({
    channelService: { markRead: (...a: [string, string, string?]) => markRead(...a) },
}));

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const message = (n: number, id: string = uuid(n)) =>
    ({ messageIdWithChatId: id, taskId: n }) as unknown as MessageProps;
const chat = (messages: MessageProps[]): ChatProps =>
    ({ chatType: 3, chatId: "chan-1", messages }) as unknown as ChatProps;

const FULL = [1, 2, 3, 4, 5].map((n) => message(n));
// The filter keeps cards 1, 3 and 4: 2 is hidden before them, 5 after the last one shown.
const VIEW = [FULL[0], FULL[2], FULL[3]];

const mount = (props: {
    currentChat: ChatProps;
    fullMessages?: readonly unknown[];
    viewKey?: string;
}) =>
    renderHook(
        (p: typeof props) =>
            useReadStatusManagement({ ...p, myself: {} as never, useCM: {}, isThread: false }),
        { initialProps: props }
    );

const seen = (result: { current: { handleSeenIndex: (i: number) => void } }, index: number) => {
    act(() => result.current.handleSeenIndex(index));
    act(() => {
        vi.advanceTimersByTime(600);
    });
};

beforeEach(() => {
    vi.useFakeTimers();
    markRead.mockReset();
    markRead.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe("with no filter", () => {
    it("reads up to the message seen", () => {
        const { result } = mount({ currentChat: chat(FULL) });
        seen(result, 2);
        expect(markRead).toHaveBeenCalledTimes(1);
        expect(markRead).toHaveBeenCalledWith("chan-1", uuid(3), undefined);
    });

    it("a full list that IS the view is not a filter", () => {
        const c = chat(FULL);
        const { result } = mount({ currentChat: c, fullMessages: c.messages });
        seen(result, 4);
        expect(markRead).toHaveBeenCalledWith("chan-1", uuid(5), undefined);
        seen(result, 2); // already past it
    });
});

describe("with the filter on", () => {
    it("reads up to a card in the middle of the view, by the view's own position", () => {
        const { result } = mount({ currentChat: chat(VIEW), fullMessages: FULL, viewKey: "k1" });
        seen(result, 1); // the second card SHOWN is task 3
        expect(markRead).toHaveBeenCalledWith("chan-1", uuid(3), undefined);
    });

    it("reads the whole chat once the view's last card is seen, hidden cards after it included", () => {
        const { result } = mount({ currentChat: chat(VIEW), fullMessages: FULL, viewKey: "k1" });
        seen(result, 2); // the last card shown is task 4; task 5 is hidden after it
        expect(markRead).toHaveBeenCalledTimes(1);
        expect(markRead).toHaveBeenCalledWith("chan-1", uuid(5), undefined);
    });

    it("walks back from an unsent message at the end of the chat to the newest real one", () => {
        const full = [...FULL, message(6, "corr-abc123")];
        const { result } = mount({ currentChat: chat(VIEW), fullMessages: full, viewKey: "k1" });
        seen(result, 2);
        expect(markRead).toHaveBeenCalledWith("chan-1", uuid(5), undefined);
    });

    it("an empty view reads nothing", () => {
        const { result } = mount({ currentChat: chat([]), fullMessages: FULL, viewKey: "k1" });
        seen(result, 0);
        expect(markRead).not.toHaveBeenCalled();
    });

    it("forgets how far it had read when the view changes, because a position no longer means the same card", () => {
        const { result, rerender } = mount({
            currentChat: chat(VIEW),
            fullMessages: FULL,
            viewKey: "k1",
        });
        seen(result, 1); // task 3
        expect(markRead).toHaveBeenLastCalledWith("chan-1", uuid(3), undefined);

        // The filter changed: position 1 is now task 2 (a different card). Without the reset it
        // would be ignored as "already read".
        const view2 = [FULL[0], FULL[1], FULL[2], FULL[3]];
        rerender({ currentChat: chat(view2), fullMessages: FULL, viewKey: "k2" });
        seen(result, 1);
        expect(markRead).toHaveBeenLastCalledWith("chan-1", uuid(2), undefined);
        expect(markRead).toHaveBeenCalledTimes(2);
    });

    it("keeps its high-water mark while the view stays the same", () => {
        const { result } = mount({ currentChat: chat(VIEW), fullMessages: FULL, viewKey: "k1" });
        seen(result, 1);
        seen(result, 0); // scrolling back up over what is read
        expect(markRead).toHaveBeenCalledTimes(1);
    });
});
