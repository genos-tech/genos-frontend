/**
 * The socket handlers are set up again for a new token or a changed chat list, never merely
 * because an object they read (the socket, myself, the open task) is new; when they are set up
 * again they get the values of that moment.
 */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { webSocketSync } from "../hooks/common/useSyncManagement";
import { wsJoinTeamHook } from "../hooks/common/useWebSocket";

const handlers = vi.hoisted(() => ({ setup: vi.fn(), cleanup: vi.fn() }));

vi.mock("../hooks/common/handlers/websocket-handlers", () => ({
    setupWebSocketHandlers: handlers.setup,
    cleanupWebSocketHandlers: handlers.cleanup,
}));

beforeEach(() => {
    handlers.setup.mockClear();
    handlers.cleanup.mockClear();
});

const fakeSocket = () => ({ on: vi.fn(), off: vi.fn() });

describe("webSocketSync", () => {
    const chats = {
        allChats: [],
        currentMainChat: null,
        currentSubChat: null,
        currentThreadChat: null,
    };
    const notificationManager = {};
    const props = (accessToken: string, socket: unknown, previewTaskId: number) => ({
        accessToken,
        socket,
        myself: { userId: "u1" },
        isLoading: false,
        funcSetInboxItems: vi.fn(),
        currentProject: { projectId: previewTaskId },
        currentPreviewTaskId: previewTaskId,
        setIsTaskCommentUpdated: vi.fn(),
        useCM: { ...chats },
        useTEM: {},
        notificationManager,
    });

    it("waits for a new token, then uses everything as it is by then", () => {
        const first = fakeSocket();
        const second = fakeSocket();
        const { rerender, unmount } = renderHook((p) => webSocketSync(p as never), {
            initialProps: props("tok-1", first, 1),
        });
        expect(handlers.setup).toHaveBeenCalledTimes(1);

        rerender(props("tok-1", second, 2));
        expect(handlers.setup).toHaveBeenCalledTimes(1);
        expect(handlers.cleanup).not.toHaveBeenCalled();

        const latest = props("tok-2", second, 3);
        rerender(latest);
        expect(handlers.cleanup.mock.calls).toEqual([[first]]);
        expect(handlers.setup).toHaveBeenCalledTimes(2);
        expect(handlers.setup.mock.calls[1]).toEqual([
            second,
            latest.myself,
            "tok-2",
            latest.currentProject,
            3,
            latest.setIsTaskCommentUpdated,
            latest.funcSetInboxItems,
            latest.useCM,
            latest.useTEM,
            notificationManager,
        ]);

        unmount();
        expect(handlers.cleanup.mock.calls[1]).toEqual([second]);
    });
});

describe("wsJoinTeamHook", () => {
    it("listens again only for a new token, on the socket of that moment", () => {
        const first = fakeSocket();
        const second = fakeSocket();
        const { rerender, unmount } = renderHook((p) => wsJoinTeamHook(p as never), {
            initialProps: { socket: first, accessToken: "tok-1" },
        });
        expect(first.on).toHaveBeenCalledTimes(1);

        rerender({ socket: second, accessToken: "tok-1" });
        expect(second.on).not.toHaveBeenCalled();
        expect(first.off).not.toHaveBeenCalled();

        rerender({ socket: second, accessToken: "tok-2" });
        expect(first.off.mock.calls).toEqual([["auth_error"]]);
        expect(second.on).toHaveBeenCalledTimes(1);

        unmount();
        expect(second.off.mock.calls).toEqual([["auth_error"]]);
    });
});
