/**
 * The workspace can go away while its page stays: the phone app keeps one web view and sends it
 * from page to page (MIP-3847). Its connection closes with it, or one more is open each time.
 */
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useWebSocket } from "../hooks/common/useWebSocket";
import type { UserProps } from "../types/admin";

const sockets: Array<{ disconnect: ReturnType<typeof vi.fn> }> = [];

vi.mock("socket.io-client", () => ({
    io: () => {
        const made = {
            connected: true,
            disconnect: vi.fn(),
            emit: vi.fn(),
            on: vi.fn(),
            off: vi.fn(),
        };
        sockets.push(made);
        return made;
    },
}));
vi.mock("../services/api", () => ({ authApi: vi.fn() }));

const myself = { userId: "u-1", teamId: "t-1" } as UserProps;

describe("the live connection", () => {
    beforeEach(() => {
        sockets.length = 0;
    });

    it("closes when the workspace is taken down", () => {
        const { unmount } = renderHook(() => useWebSocket("tok", myself, "t-1"));
        expect(sockets).toHaveLength(1);
        expect(sockets[0].disconnect).not.toHaveBeenCalled();
        unmount();
        expect(sockets[0].disconnect).toHaveBeenCalled();
    });

    it("after a change of team, only the new one is open, and it closes too", () => {
        const { rerender, unmount } = renderHook((team) => useWebSocket("tok", myself, team), {
            initialProps: "t-1",
        });
        rerender("t-2");
        expect(sockets).toHaveLength(2);
        expect(sockets[0].disconnect).toHaveBeenCalled();
        expect(sockets[1].disconnect).not.toHaveBeenCalled();
        unmount();
        expect(sockets[1].disconnect).toHaveBeenCalled();
    });
});
