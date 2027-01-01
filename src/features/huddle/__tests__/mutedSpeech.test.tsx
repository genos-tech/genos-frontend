import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { microphoneTrack } from "../callController";
import type { Call, CallPerson } from "../types";
import { useMutedSpeech } from "../useMutedSpeech";

vi.mock("../callController", () => ({ microphoneTrack: vi.fn() }));

/** 0 is silence; 128 is as loud as it gets. */
let loudness = 0;
const closed = vi.fn();
const copy = { enabled: false, stop: vi.fn() };
const running = { readyState: "live", enabled: false, clone: () => copy };
const connected: unknown[] = [];
const getUserMedia = vi.fn();
let permission = "prompt";

const me = (patch: Partial<CallPerson> = {}) =>
    ({ id: "me", isMe: true, micOn: false, speaking: false, ...patch }) as CallPerson;
const call = (...people: CallPerson[]) => ({ phase: "connected", people }) as unknown as Call;
const listen = async (first = call(me())) => {
    const view = renderHook((c: Call) => useMutedSpeech(c), { initialProps: first });
    await act(() => vi.advanceTimersByTimeAsync(0));
    return view;
};
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    loudness = 0;
    permission = "prompt";
    copy.enabled = false;
    connected.length = 0;
    vi.mocked(microphoneTrack).mockReturnValue(running as never);
    vi.stubGlobal("MediaStream", class {});
    vi.stubGlobal(
        "AudioContext",
        class {
            createAnalyser = () => ({
                fftSize: 512,
                getByteTimeDomainData: (wave: Uint8Array) => wave.fill(128 + loudness),
            });
            createMediaStreamSource = () => ({
                connect: (to: unknown) => connected.push(to),
            });
            resume = async () => undefined;
            close = async () => closed();
        }
    );
    Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia },
    });
    Object.defineProperty(navigator, "permissions", {
        configurable: true,
        value: { query: async () => ({ state: permission }) },
    });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("talking while muted (MIP-3963)", () => {
    it("says so after a moment of speech, on a copy that goes to the meter only", async () => {
        const view = await listen();
        expect(copy.enabled).toBe(true);
        expect(running.enabled).toBe(false);
        await pass(1000);
        expect(view.result.current).toBe(false);
        loudness = 40;
        await pass(800);
        expect(view.result.current).toBe(true);
        expect(connected).toHaveLength(1);
        expect(connected[0]).toHaveProperty("getByteTimeDomainData");
        loudness = 0;
        await pass(6000);
        expect(view.result.current).toBe(false);
    });

    it("is not set off by one noise", async () => {
        const view = await listen();
        loudness = 40;
        await pass(200);
        loudness = 0;
        await pass(1000);
        expect(view.result.current).toBe(false);
    });

    it("asks for a louder voice while another person talks", async () => {
        const ann = { id: "ann", isMe: false, speaking: true } as CallPerson;
        const view = await listen(call(me(), ann));
        // What speakers give back: enough alone, not over somebody.
        loudness = 8;
        await pass(1500);
        expect(view.result.current).toBe(false);
        loudness = 40;
        await pass(800);
        expect(view.result.current).toBe(true);
    });

    it("lets the copy go when I unmute or leave", async () => {
        const view = await listen();
        view.rerender(call(me({ micOn: true })));
        expect(copy.stop).toHaveBeenCalled();
        expect(closed).toHaveBeenCalled();
    });

    it("never asks for a microphone that was not allowed", async () => {
        vi.mocked(microphoneTrack).mockReturnValue(null);
        await listen();
        expect(getUserMedia).not.toHaveBeenCalled();
    });

    it("opens its own where the microphone was allowed before", async () => {
        vi.mocked(microphoneTrack).mockReturnValue(null);
        permission = "granted";
        const track = { stop: vi.fn() };
        getUserMedia.mockResolvedValue({ getAudioTracks: () => [track] });
        const view = await listen();
        view.unmount();
        expect(getUserMedia).toHaveBeenCalled();
        expect(track.stop).toHaveBeenCalled();
    });
});
