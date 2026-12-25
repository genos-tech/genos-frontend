import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { leave, rejoin, startSound, stayAlone, toggleDevice } from "../callController";
import { callState, patchCall, resetCallState, setCallState } from "../callStore";
import { HuddleCall } from "../HuddleCall";
import type { Call, CallPerson } from "../types";

vi.mock("../callController", () => ({
    ALONE_ENDS_MS: 600_000,
    leave: vi.fn(),
    rejoin: vi.fn(),
    startSound: vi.fn(),
    stayAlone: vi.fn(),
    toggleDevice: vi.fn().mockResolvedValue(null),
}));

const NOW = new Date("2026-12-24T09:00:00Z").getTime();
const person = (id: string, patch: Partial<CallPerson> = {}): CallPerson => ({
    id,
    userId: id,
    isMe: id === "me",
    speaking: false,
    micOn: true,
    camera: null,
    screen: null,
    ...patch,
});
const show = (patch: Partial<Call> = {}) => {
    setCallState({
        call: {
            channelId: "c1",
            chatName: "general",
            huddleId: "h1",
            phase: "connected",
            joinedAt: NOW - 724_000,
            brokenAt: null,
            retriesStopped: false,
            aloneSince: null,
            people: [person("ann"), person("me")],
            problem: null,
            soundBlocked: false,
            fullView: false,
            ...patch,
        },
    });
    return render(
        <CssVarsProvider>
            <MemoryRouter>
                <AvatarContextProvider
                    value={
                        {
                            myself: { userId: "me", userName: "Sam" },
                            teamMemberProfiles: { ann: { userId: "ann", userName: "Ann" } },
                        } as never
                    }
                >
                    <HuddleCall />
                </AvatarContextProvider>
            </MemoryRouter>
        </CssVarsProvider>
    );
};
const said = () => screen.getByRole("status").textContent;
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.mocked(toggleDevice).mockResolvedValue(null);
    vi.mocked(rejoin).mockClear();
});
afterEach(() => {
    cleanup();
    resetCallState();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("the line at the top", () => {
    it("shows the chat and the time, and gives its room back when the call ends", () => {
        show();
        const line = screen.getByRole("region", { name: "Huddle in general" });
        expect(line.textContent).toContain("general");
        expect(line.textContent).toContain("12:04");
        expect(document.documentElement.style.getPropertyValue("--huddle-bar-h")).not.toBe("");
        act(() => resetCallState());
        expect(document.documentElement.style.getPropertyValue("--huddle-bar-h")).toBe("");
    });

    it("mutes and leaves", () => {
        show();
        click("Mute");
        expect(toggleDevice).toHaveBeenCalledWith("microphone");
        click("Leave");
        expect(leave).toHaveBeenCalled();
    });

    it("connecting", () => {
        show({ phase: "connecting", people: [] });
        expect(said()).toBe("Connecting…");
    });

    it("alone: quiet for a minute, then says when it ends", () => {
        show({ aloneSince: NOW - 50_000 });
        expect(said()).toBe("");
        act(() => void vi.advanceTimersByTime(11_000));
        expect(said()).toContain("Only you are here. Ends in 9 min");
        click("Stay");
        expect(stayAlone).toHaveBeenCalled();
    });

    it("connection lost: 'Rejoin' after 30 seconds", () => {
        show({ phase: "lost", brokenAt: NOW });
        expect(said()).toBe("Connection lost. Reconnecting…");
        act(() => void vi.advanceTimersByTime(30_000));
        click("Rejoin");
        expect(rejoin).toHaveBeenCalled();
    });

    it("stopped trying: no longer says it is reconnecting, and keeps 'Rejoin'", () => {
        show({ phase: "lost", brokenAt: NOW - 6 * 60_000, retriesStopped: true });
        expect(said()).toBe("Connection lost.Rejoin");
        click("Rejoin");
        expect(rejoin).toHaveBeenCalled();
    });

    it("on another device: 'Move it here', or close the message", () => {
        show({ phase: "moved", people: [] });
        expect(said()).toContain("This huddle is on your other device");
        expect(screen.queryByRole("button", { name: "Mute" })).toBeNull();
        click("Move it here");
        expect(rejoin).toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "Close message" })).toBeTruthy();
    });

    it("the browser keeps the sound off: one click turns it on", () => {
        show({ soundBlocked: true });
        click("Turn on sound");
        expect(startSound).toHaveBeenCalled();
    });

    it("a refused microphone: 'How to allow' opens the steps", () => {
        show({ problem: { device: "microphone", trouble: "blocked" } });
        expect(said()).toContain("Genos can't use your microphone");
        click("How to allow");
        expect(screen.getByRole("dialog").textContent).toContain("Turn on Microphone and Camera");
    });

    it("no microphone, or one in use: try again", () => {
        show({ problem: { device: "microphone", trouble: "missing" } });
        expect(said()).toContain("No microphone found");
        click("Try again");
        expect(toggleDevice).toHaveBeenCalledWith("microphone");
    });
});

describe("while the connection is mended", () => {
    const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

    it("what is on can be turned off; nothing can be turned on", () => {
        const camera = { attach: vi.fn(), detach: vi.fn() };
        show({ phase: "reconnecting", brokenAt: NOW, people: [person("me", { camera })] });
        expect(button("Mute").disabled).toBe(false);
        expect(button("Turn camera off").disabled).toBe(false);
        cleanup();
        show({ phase: "reconnecting", brokenAt: NOW, people: [person("me", { micOn: false })] });
        expect(button("Unmute").disabled).toBe(true);
        expect(button("Turn camera on").disabled).toBe(true);
        cleanup();
        show({ phase: "lost", brokenAt: NOW });
        expect(button("Mute").disabled).toBe(true);
    });
});

describe("the keyboard", () => {
    const focused = () => document.activeElement?.getAttribute("aria-label");

    it("a message that comes or goes leaves the focus where it was", () => {
        show();
        screen.getByRole("button", { name: "Mute" }).focus();
        act(() => patchCall({ problem: { device: "camera", trouble: "busy" } }));
        expect(focused()).toBe("Mute");
        act(() => patchCall({ problem: null }));
        expect(focused()).toBe("Mute");
    });

    it("the full view gives the focus back to the button that opened it", () => {
        show();
        screen.getByRole("button", { name: "Open full view" }).focus();
        click("Open full view");
        expect(focused()).toBe("Huddle in general");
        fireEvent.keyDown(document.activeElement!, { key: "Escape" });
        expect(focused()).toBe("Open full view");
    });
});

describe("the full view", () => {
    it("shows everybody, me last as You, and goes back", () => {
        show({ fullView: true, people: [person("me"), person("ann", { micOn: false })] });
        const names = screen
            .getAllByRole("listitem")
            .map((tile) => tile.getAttribute("aria-label"));
        expect(names).toEqual(["Ann, microphone off", "You"]);
        click("Back to Genos");
        expect(callState().call?.fullView).toBe(false);
    });

    it("Escape goes back", () => {
        show({ fullView: true });
        fireEvent.keyDown(screen.getByTestId("huddle-full-view"), { key: "Escape" });
        expect(callState().call?.fullView).toBe(false);
    });

    it("another person's screen is large; my own is a note with a way to stop", () => {
        const screenTrack = { attach: vi.fn(), detach: vi.fn() };
        show({ fullView: true, people: [person("ann", { screen: screenTrack }), person("me")] });
        expect(screen.getByText("Ann's screen")).toBeTruthy();
        expect(screenTrack.attach).toHaveBeenCalledTimes(1);
        cleanup();
        expect(screenTrack.detach).toHaveBeenCalledTimes(1);
        show({ fullView: true, people: [person("ann"), person("me", { screen: screenTrack })] });
        expect(screen.getByText("You are sharing your screen")).toBeTruthy();
        expect(screenTrack.attach).toHaveBeenCalledTimes(1);
    });
});

describe("the line while a direct message rings (MIP-3895)", () => {
    const alone = { chatName: "Ann", people: [person("me")] };

    it("says it is ringing, then that nobody answered", () => {
        show({ ...alone, aloneSince: NOW, ringingUntil: NOW + 30_000 });
        expect(said()).toBe("Ringing Ann…");
        act(() => vi.advanceTimersByTime(31_000));
        expect(said()).toBe("Ann didn't answer yet");
    });

    it("says nothing of it once somebody is there", () => {
        show({ aloneSince: null, ringingUntil: NOW + 30_000 });
        expect(said()).toBe("");
    });
});
