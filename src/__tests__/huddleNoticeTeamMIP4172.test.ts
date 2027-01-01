// A tap on the notification of a huddle in another team changes to that team first (MIP-4172).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listenForNoticeTaps } from "../features/huddle/noticeTaps";
import { askToJoin } from "../features/huddle/ringing";
import { requestAppNavigate } from "../services/appNavigate";
import { channelService } from "../services/channel/channelService";
import { OPEN_IN_TEAM_EVENT, type TeamPage } from "../services/notifications/openInTeam";

vi.mock("../features/huddle/ringing", () => ({ askToJoin: vi.fn(), dismissRing: vi.fn() }));
vi.mock("../features/huddle/liveHuddles", () => ({
    huddleSession: () => null,
    refreshLiveHuddles: vi.fn(async () => {}),
}));
vi.mock("../services/appNavigate", () => ({ requestAppNavigate: vi.fn() }));

const CHAT = "/workspace/chat/gm/c1";
const worker = new EventTarget();
const asked: TeamPage[] = [];
const take = (event: Event) => {
    asked.push((event as CustomEvent<TeamPage>).detail);
    event.preventDefault();
};
const listed = new Map<string, unknown>();
let stop = () => {};

const tap = (action: string, url: string) =>
    worker.dispatchEvent(
        new MessageEvent("message", {
            data: { type: "huddle-notice", action, huddleId: "h1", channelId: "c1", url },
        })
    );

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    asked.length = 0;
    listed.clear();
    localStorage.setItem("teamId", "home");
    vi.spyOn(channelService, "getSnapshot").mockReturnValue({
        channels: listed,
    } as unknown as ReturnType<typeof channelService.getSnapshot>);
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: worker });
    window.addEventListener(OPEN_IN_TEAM_EVENT, take);
    stop = listenForNoticeTaps();
});

afterEach(() => {
    stop();
    window.removeEventListener(OPEN_IN_TEAM_EVENT, take);
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("a huddle's notification of another team", () => {
    it("asks for that team, and joins once the app is in it", async () => {
        tap("join", `${window.location.origin}${CHAT}?team=other`);
        expect(asked).toEqual([{ teamId: "other", path: CHAT, inPlace: true }]);
        expect(requestAppNavigate).not.toHaveBeenCalled();
        expect(askToJoin).not.toHaveBeenCalled();

        localStorage.setItem("teamId", "other");
        await vi.advanceTimersByTimeAsync(500);
        expect(askToJoin).toHaveBeenCalledWith("c1");
    });

    it("joins nothing when the team is not the person's any more", async () => {
        tap("join", `${CHAT}?team=other`);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(askToJoin).not.toHaveBeenCalled();
    });

    it("stays for a chat that is listed here too", () => {
        listed.set("c1", {});
        tap("join", `${CHAT}?team=other`);
        expect(asked).toEqual([]);
        expect(requestAppNavigate).toHaveBeenCalledWith(CHAT);
        expect(askToJoin).toHaveBeenCalledWith("c1");
    });

    it("opens as before in the team that is open", () => {
        tap("open", `${CHAT}?team=home`);
        expect(asked).toEqual([]);
        expect(requestAppNavigate).toHaveBeenCalledWith(CHAT);
    });
});
