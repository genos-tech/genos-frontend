/**
 * The chat list is read by the page load. The timer that remembers the last open chat re-reads it
 * only when the person moves from one chat to another, not for the page's first chat or none.
 */

import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadV3Chats } from "../../features/chat/services/loadV3Chats";
import { useChatManagement } from "../../hooks/chats/useChatManagement";
import type { UserProps } from "../../types/admin";
import type { ChatProps } from "../../types/chat";

const snapshot = vi.hoisted(() => ({
    channels: new Map<string, unknown>(),
    channelsVersion: 1,
    flagByMessageId: new Map(),
    flags: new Map(),
    flagsVersion: 1,
    membersByChannel: new Map(),
    messagesByChannel: new Map<string, unknown[]>(),
    pinByChannelId: new Map(),
    retentionByChannel: new Map(),
}));

vi.mock("../../services/channel/channelService", () => ({
    channelService: {
        fetchCompletedFlags: vi.fn(async () => undefined),
        fetchMessageById: vi.fn(async () => undefined),
        getSnapshot: () => snapshot,
        subscribe: () => () => undefined,
        syncChannel: vi.fn(async () => undefined),
    },
}));
vi.mock("../../features/chat/services/loadV3Chats", () => ({
    loadV3Chats: vi.fn(async () => []),
}));
vi.mock("../../features/chat/components/sidebar/activity/services/popActivityMessages", () => ({
    popActivityMessages: vi.fn(async () => []),
}));

const myself = { userId: "u-1" } as unknown as UserProps;
const chat = (chatId: string) =>
    ({ chatId, chatType: 2, chatName: chatId, messages: [] }) as unknown as ChatProps;
const reads = () => vi.mocked(loadV3Chats).mock.calls.length;
const settle = () => act(() => vi.advanceTimersByTimeAsync(600));

describe("chat list reads around the last-open-chat timer", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.mocked(loadV3Chats).mockClear();
        localStorage.clear();
    });
    afterEach(() => vi.useRealTimers());

    it("reads again only on a switch from one chat to another", async () => {
        const { result } = renderHook(() => useChatManagement(myself, null), {
            wrapper: MemoryRouter,
        });
        const onMount = reads();

        await settle();
        expect(reads()).toBe(onMount); // no chat open

        act(() => result.current.setCurrentMainChat(chat("first")));
        await settle();
        expect(reads()).toBe(onMount); // the page's first chat
        expect(localStorage.getItem("lastGMChatId")).toBe("first");

        act(() => result.current.setCurrentMainChat(chat("second")));
        await settle();
        expect(reads()).toBe(onMount + 1);
        expect(localStorage.getItem("lastGMChatId")).toBe("second");
    });
});
