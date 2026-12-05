/** MIP-2781: a renewed token is handed to the open socket; the socket is recreated only if that fails. */
import { act, renderHook } from "@testing-library/react";
import { Socket } from "socket.io-client";
import { describe, expect, it } from "vitest";

import { noteSocketToken, useSocketTokenRebind } from "../hooks/common/useSocketTokenRebind";

type Ack = (error: unknown, ack?: { ok?: boolean }) => void;

const fakeSocket = (connected = true) => {
    const sent: { event: string; data: unknown; ack: Ack }[] = [];
    const socket = {
        connected,
        io: { opts: {} as { extraHeaders?: Record<string, string> } },
        timeout: () => ({
            emit: (event: string, data: unknown, ack: Ack) => sent.push({ event, data, ack }),
        }),
    };
    noteSocketToken(socket as unknown as Socket, "t1");
    return { socket: socket as unknown as Socket, sent };
};

const mount = (socket: Socket) =>
    renderHook((token: string) => useSocketTokenRebind(socket, token), { initialProps: "t1" });

describe("socket token rebind", () => {
    it("sends the new token once and keeps the socket when the server accepts it", () => {
        const { socket, sent } = fakeSocket();
        const view = mount(socket);
        expect(sent).toHaveLength(0);
        view.rerender("t2");
        view.rerender("t2");
        expect(sent.map((s) => [s.event, s.data])).toEqual([["rebind_token", { token: "t2" }]]);
        expect(socket.io.opts.extraHeaders).toEqual({ Authorization: "t2" });
        act(() => sent[0].ack(null, { ok: true }));
        expect(view.result.current).toBe(0);
    });

    it.each([
        ["no answer (a server without the event)", new Error("timeout"), undefined],
        ["a refusal", null, { ok: false }],
    ])("recreates the socket on %s", (_name, error, ack) => {
        const { socket, sent } = fakeSocket();
        const view = mount(socket);
        view.rerender("t2");
        act(() => sent[0].ack(error, ack));
        expect(view.result.current).toBe(1);
    });

    it("recreates a socket that is not connected", () => {
        const { socket, sent } = fakeSocket(false);
        const view = mount(socket);
        view.rerender("t2");
        expect(sent).toHaveLength(0);
        expect(view.result.current).toBe(1);
    });
});
