/**
 * MIP-3461: a socket Approve or Reject (types 1-4) shows its answer before the server stores it.
 * When genos-sockets says it was not stored (`request_error` with the card's `itemId`, or
 * `auth_error`), the card goes back to the request's stored state.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { InboxItemConfig } from "../features/inbox/components/inboxItemConfig";
import { useInboxResponse } from "../features/inbox/components/useInboxResponse";
import type { InboxItemProps } from "../types/common";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

type Handler = (data?: unknown) => void;

const fakeSocket = () => {
    const handlers = new Map<string, Set<Handler>>();
    return {
        emit: vi.fn(),
        on: (event: string, handler: Handler) => {
            handlers.set(event, (handlers.get(event) ?? new Set()).add(handler));
        },
        off: (event: string, handler: Handler) => {
            handlers.get(event)?.delete(handler);
        },
        receive: (event: string, data?: unknown) =>
            act(() => handlers.get(event)?.forEach((handler) => handler(data))),
        listeners: () => [...handlers.values()].reduce((n, set) => n + set.size, 0),
    };
};

const config = { approveEvent: "approve_x", rejectEvent: "reject_x" } as InboxItemConfig;

const card = (requestStatus: InboxItemProps["requestStatus"] = "pending") =>
    ({ itemId: 7, itemType: 1, requestStatus }) as unknown as InboxItemProps;

const mount = () => {
    const socket = fakeSocket();
    const view = renderHook(({ item }) => useInboxResponse(item, config, socket as never), {
        initialProps: { item: card() },
    });
    return { socket, ...view };
};

describe("a socket answer the server did not store", () => {
    it.each(["approve", "reject"] as const)("is dropped after a refused %s", (how) => {
        const { socket, result } = mount();
        act(() => result.current[how]());
        expect(result.current.isHandled).toBe(true);

        socket.receive("request_error", { message: "no", itemId: 7 });

        expect(result.current.status).toBe("pending");
        expect(result.current.isHandled).toBe(false);
    });

    it("is dropped when the socket refuses the token", () => {
        const { socket, result } = mount();
        act(() => result.current.approve());

        socket.receive("auth_error", { message: "no" });

        expect(result.current.status).toBe("pending");
    });

    it("stays when the refusal is for another card, or names none", () => {
        const { socket, result } = mount();
        act(() => result.current.approve());

        socket.receive("request_error", { message: "no", itemId: 8 });
        socket.receive("request_error", { message: "no" });

        expect(result.current.status).toBe("approved");
    });

    it("gives way to the stored answer once the Inbox is read again", () => {
        const { result, rerender } = mount();
        act(() => result.current.approve());

        rerender({ item: card("rejected") });

        expect(result.current.status).toBe("rejected");
    });

    it("can be given again after a refusal", () => {
        const { socket, result } = mount();
        act(() => result.current.approve());
        socket.receive("request_error", { itemId: 7 });

        act(() => result.current.reject());

        expect(result.current.status).toBe("rejected");
        expect(socket.emit).toHaveBeenCalledTimes(2);
    });

    it("leaves no listener behind", () => {
        const { socket, result, unmount } = mount();
        expect(socket.listeners()).toBe(0);
        act(() => result.current.approve());
        unmount();
        expect(socket.listeners()).toBe(0);
    });
});
