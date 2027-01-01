/** MIP-3895: what the app does with a tap on a huddle's notification. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestAppNavigate } from "../../../services/appNavigate";
import { listenForNoticeTaps } from "../noticeTaps";
import { askToJoin, dismissRing } from "../ringing";

vi.mock("../../../services/appNavigate", () => ({ requestAppNavigate: vi.fn() }));
vi.mock("../ringing", () => ({ askToJoin: vi.fn(), dismissRing: vi.fn() }));
vi.mock("../liveHuddles", () => ({ huddleSession: () => ({ accessToken: "token" }) }));

const worker = new EventTarget();
const tell = (data: unknown) => worker.dispatchEvent(new MessageEvent("message", { data }));
let stop = () => {};

beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, "serviceWorker", { value: worker, configurable: true });
});
afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

const notice = (action: string) => ({
    type: "huddle-notice",
    action,
    huddleId: "h1",
    channelId: "c1",
    url: `${window.location.origin}/workspace/chat/dm/c1`,
});

describe("a tap the service worker passes on", () => {
    it("Join opens the chat without loading the app again, and asks to join", () => {
        stop = listenForNoticeTaps();
        tell(notice("join"));
        expect(requestAppNavigate).toHaveBeenCalledWith("/workspace/chat/dm/c1");
        expect(askToJoin).toHaveBeenCalledWith("c1");
    });

    it("a tap on the card only opens the chat", () => {
        stop = listenForNoticeTaps();
        tell(notice("open"));
        expect(requestAppNavigate).toHaveBeenCalled();
        expect(askToJoin).not.toHaveBeenCalled();
    });

    it("Not now declines, and goes nowhere", () => {
        stop = listenForNoticeTaps();
        tell(notice("dismiss"));
        expect(dismissRing).toHaveBeenCalledWith("h1", "token");
        expect(requestAppNavigate).not.toHaveBeenCalled();
    });
});

describe("the Join that opened the page", () => {
    const kept = (at: number) => {
        const cache = {
            match: vi.fn(async () => new Response(JSON.stringify({ channelId: "c1", at }))),
            delete: vi.fn(async () => true),
        };
        vi.stubGlobal("caches", { open: vi.fn(async () => cache) });
        return cache;
    };

    it("is read once", async () => {
        const cache = kept(Date.now());
        stop = listenForNoticeTaps();
        await vi.waitFor(() => expect(askToJoin).toHaveBeenCalledWith("c1"));
        expect(cache.delete).toHaveBeenCalled();
    });

    it("is dropped when it is old", async () => {
        const cache = kept(Date.now() - 120_000);
        stop = listenForNoticeTaps();
        await vi.waitFor(() => expect(cache.delete).toHaveBeenCalled());
        await Promise.resolve();
        expect(askToJoin).not.toHaveBeenCalled();
    });
});
