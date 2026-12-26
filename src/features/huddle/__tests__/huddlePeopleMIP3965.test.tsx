/** MIP-3965: the People list of a call, ringing a chat member in, and the card of who is rung. */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { NotificationsContext } from "../../../services/notifications/notificationsContextState";
import { resetCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { fetchRingable, requestRing } from "../huddleApi";
import { HuddlePeople } from "../HuddlePeople";
import { HuddleRings } from "../HuddleRings";
import { noteDismissed, offerRing, resetRings, RING_MS, ringState } from "../ringing";
import { startRinging } from "../ringSound";
import type { Call, CallPerson, LiveHuddle, RingIn } from "../types";

vi.mock("../huddle", () => ({ joinHuddle: vi.fn() }));
vi.mock("../huddleApi", () => ({
    fetchRingable: vi.fn(),
    requestRing: vi.fn(),
    requestDismiss: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../liveHuddles", () => ({
    huddleSession: () => ({ accessToken: "token", userId: "me" }),
    useHuddlesOn: () => true,
    useLiveHuddle: () => undefined,
    liveHuddleIn: () => undefined,
}));
vi.mock("../ringSound", () => ({ startRinging: vi.fn(() => vi.fn()) }));
vi.mock("../../../services/notifications/windowInUse", () => ({ isWindowInUse: () => true }));
vi.mock("../../../services/channel/channelService", () => ({
    channelService: { getSnapshot: () => ({ channels: new Map([["c1", { title: "release" }]]) }) },
}));

const manager = {
    notify: vi.fn(),
    isMuted: vi.fn(() => false),
    getIsSnoozedNow: vi.fn(() => false),
    isCategoryEnabled: vi.fn(() => true),
};

const profiles = {
    myself: { userId: "me", userName: "Ken" },
    teamMemberProfiles: {
        ann: { userId: "ann", userName: "Aiko" },
        sam: { userId: "sam", userName: "Sam" },
        yui: { userId: "yui", userName: "Yui" },
    },
} as never;

const wrap = (node: React.ReactNode) => (
    <CssVarsProvider>
        <NotificationsContext.Provider value={{ manager } as never}>
            <AvatarContextProvider value={profiles}>{node}</AvatarContextProvider>
        </NotificationsContext.Provider>
    </CssVarsProvider>
);

const person = (userId: string, patch: Partial<CallPerson> = {}): CallPerson => ({
    id: `p-${userId}`,
    userId,
    isMe: userId === "me",
    speaking: false,
    micOn: true,
    camera: null,
    screen: null,
    ...patch,
});
const call = (patch: Partial<Call> = {}): Call => ({
    channelId: "c1",
    chatName: "release",
    huddleId: "h1",
    phase: "connected",
    joinedAt: 0,
    brokenAt: null,
    retriesStopped: false,
    aloneSince: null,
    people: [person("ann", { micOn: false }), person("me")],
    problem: null,
    soundBlocked: false,
    fullView: true,
    ...patch,
});

const settle = () => act(async () => {});
const ringButton = (name: string) => screen.getByRole("button", { name: `Ring ${name}` });

beforeEach(() => {
    vi.useFakeTimers();
    resetRings();
    resetCallState();
    vi.clearAllMocks();
    vi.mocked(fetchRingable).mockResolvedValue(["yui", "sam"]);
    vi.mocked(requestRing).mockResolvedValue(undefined);
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("the People list", () => {
    it("shows who is in the call and who of the chat is not", async () => {
        render(wrap(<HuddlePeople call={call()} />));
        await settle();
        const here = screen.getByRole("list", { name: "In the call" });
        expect(within(here).getAllByRole("listitem")).toHaveLength(2);
        expect(here.textContent).toContain("Aiko");
        expect(within(here).getByLabelText("Aiko, microphone off")).toBeTruthy();
        const away = screen.getByRole("list", { name: "Not here yet" });
        expect(
            within(away)
                .getAllByRole("button")
                .map((button) => button.getAttribute("aria-label"))
        ).toEqual(["Ring Sam", "Ring Yui"]);
        expect(fetchRingable).toHaveBeenCalledWith("token", "h1");
    });

    it("rings once, says so on the button, and offers it again afterwards", async () => {
        render(wrap(<HuddlePeople call={call()} />));
        await settle();
        fireEvent.click(ringButton("Sam"));
        await settle();
        expect(requestRing).toHaveBeenCalledWith("token", "h1", "sam");
        expect(ringButton("Sam").textContent).toBe("Ringing…");
        expect((ringButton("Sam") as HTMLButtonElement).disabled).toBe(true);
        expect((ringButton("Yui") as HTMLButtonElement).disabled).toBe(false);
        act(() => vi.advanceTimersByTime(RING_MS));
        expect(ringButton("Sam").textContent).toBe("Ring");
    });

    it("says when the ring did not work", async () => {
        vi.mocked(requestRing).mockRejectedValueOnce({ response: { status: 429 } });
        render(wrap(<HuddlePeople call={call()} />));
        await settle();
        fireEvent.click(ringButton("Sam"));
        await settle();
        expect(screen.getByRole("alert").textContent).toBe("Too many rings. Wait a minute.");
        vi.mocked(requestRing).mockRejectedValueOnce(new Error("offline"));
        fireEvent.click(ringButton("Sam"));
        await settle();
        expect(screen.getByRole("alert").textContent).toBe("Couldn't ring. Try again.");
        expect(ringButton("Sam").textContent).toBe("Ring");
    });

    it("offers to read the list again when it did not load", async () => {
        vi.mocked(fetchRingable).mockRejectedValueOnce(new Error("offline"));
        render(wrap(<HuddlePeople call={call()} />));
        await settle();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await settle();
        expect(ringButton("Sam")).toBeTruthy();
    });

    it("says when nobody is left to ring", async () => {
        vi.mocked(fetchRingable).mockResolvedValue([]);
        render(wrap(<HuddlePeople call={call()} />));
        await settle();
        expect(screen.getByText("Everyone in this chat is here.")).toBeTruthy();
    });

    it("reads the list again when somebody comes or goes", async () => {
        const view = render(wrap(<HuddlePeople call={call()} />));
        await settle();
        view.rerender(wrap(<HuddlePeople call={call({ people: [person("me")] })} />));
        await settle();
        expect(fetchRingable).toHaveBeenCalledTimes(2);
    });
});

const huddle = (channelKind = 2): LiveHuddle => ({
    huddleId: "h1",
    channelId: "c1",
    channelKind,
    participants: [{ id: "p-ann", userId: "ann" }],
});
const ringIn = (patch: Partial<RingIn> = {}): RingIn => ({
    huddleId: "h1",
    ringId: "r1",
    callerId: "ann",
    ageSeconds: 0,
    quiet: false,
    ...patch,
});
const offer = (patch: Partial<RingIn> = {}, kind = 2) =>
    act(() => offerRing(huddle(kind), ringIn(patch), "me"));

describe("the card of somebody who is rung in", () => {
    const show = () => render(wrap(<HuddleRings accessToken="token" />));

    it("rings, names the chat, and joins the chat's call", () => {
        show();
        offer();
        expect(screen.getByRole("alert").textContent).toBe("Aikois calling you into release");
        expect(startRinging).toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Join" }));
        expect(joinHuddle).toHaveBeenCalledWith("c1", "release");
    });

    it("rings again after Not now, for a new ring only", () => {
        show();
        offer();
        fireEvent.click(screen.getByRole("button", { name: "Not now" }));
        offer();
        expect(ringState().rings).toHaveLength(0);
        offer({ ringId: "r2" });
        expect(screen.getByRole("alert")).toBeTruthy();
    });

    it("shows without sound when the ring is quiet", () => {
        show();
        offer({ quiet: true });
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.getByRole("status").textContent).toBe("Aikois calling you into release");
        expect(startRinging).not.toHaveBeenCalled();
    });

    it("makes no sound in a muted chat", () => {
        manager.isMuted.mockReturnValueOnce(true);
        show();
        offer();
        expect(manager.isMuted).toHaveBeenCalledWith(2, "c1");
        expect(startRinging).not.toHaveBeenCalled();
    });

    it("draws nothing for a ring that is over", () => {
        show();
        offer({ ageSeconds: RING_MS / 1000 });
        expect(ringState().rings).toHaveLength(0);
    });

    it("goes when it was declined on another device", () => {
        show();
        offer();
        act(() => noteDismissed(["h1"]));
        expect(ringState().rings).toHaveLength(0);
    });
});
