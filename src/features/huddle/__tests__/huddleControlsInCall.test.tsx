import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { chooseDevice, startTalking, stopTalking, toggleDevice } from "../callController";
import { raiseHand, resetSignals, signalsConnected, signalsReceived } from "../callSignals";
import { resetCallState, setCallState } from "../callStore";
import { HuddleCall } from "../HuddleCall";
import type { Call, CallPerson } from "../types";

vi.mock("../callController", () => ({
    ALONE_ENDS_MS: 600_000,
    leave: vi.fn(),
    rejoin: vi.fn(),
    startSound: vi.fn(),
    stayAlone: vi.fn(),
    toggleDevice: vi.fn().mockResolvedValue(null),
    startTalking: vi.fn(() => true),
    stopTalking: vi.fn(),
    microphoneTrack: vi.fn(() => null),
    chooseDevice: vi.fn(),
}));

const person = (id: string, patch: Partial<CallPerson> = {}): CallPerson => ({
    id,
    userId: id,
    isMe: id === "me",
    speaking: false,
    micOn: false,
    camera: null,
    screen: null,
    ...patch,
});
const send = vi.fn(async () => undefined);
const show = (patch: Partial<Call> = {}, canSend = true) => {
    setCallState({
        call: {
            channelId: "c1",
            chatName: "general",
            huddleId: "h1",
            phase: "connected",
            joinedAt: Date.now(),
            brokenAt: null,
            retriesStopped: false,
            aloneSince: null,
            people: [person("ann", { micOn: true }), person("me")],
            problem: null,
            soundBlocked: false,
            window: "bar",
            ...patch,
        },
    });
    signalsConnected({ canSend: () => canSend, send });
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
                    <input aria-label="message" />
                    <div aria-label="card" role="button" tabIndex={0} />
                    <HuddleCall />
                </AvatarContextProvider>
            </MemoryRouter>
        </CssVarsProvider>
    );
};
const space = (target: Element = document.body) => {
    const down = fireEvent.keyDown(target, { code: "Space", key: " " });
    fireEvent.keyUp(target, { code: "Space", key: " " });
    return down;
};
const bytes = (message: unknown) => new TextEncoder().encode(JSON.stringify(message));

beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.clearAllMocks();
});
afterEach(() => {
    cleanup();
    resetCallState();
    resetSignals();
    vi.unstubAllGlobals();
});

describe("the keys of a call (MIP-3963)", () => {
    it("talks while Space is held, and the page does not scroll", () => {
        show();
        expect(fireEvent.keyDown(document.body, { code: "Space" })).toBe(false);
        expect(startTalking).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(document.body, { code: "Space", repeat: true });
        expect(stopTalking).not.toHaveBeenCalled();
        fireEvent.keyUp(document.body, { code: "Space" });
        expect(startTalking).toHaveBeenCalledTimes(1);
        expect(stopTalking).toHaveBeenCalledTimes(1);
    });

    it("mutes again when the window loses the keyboard", () => {
        show();
        fireEvent.keyDown(document.body, { code: "Space" });
        fireEvent.blur(window);
        expect(stopTalking).toHaveBeenCalled();
    });

    it("mutes again when the call screens go away", () => {
        const view = show();
        fireEvent.keyDown(document.body, { code: "Space" });
        view.unmount();
        expect(stopTalking).toHaveBeenCalled();
    });

    it("never while typing, or on a button", () => {
        show();
        space(screen.getByRole("textbox", { name: "message" }));
        space(screen.getByRole("button", { name: "card" }));
        space(screen.getByRole("button", { name: "Leave" }));
        expect(startTalking).not.toHaveBeenCalled();
    });

    it("leaves Space with a modifier alone", () => {
        show();
        fireEvent.keyDown(document.body, { code: "Space", ctrlKey: true });
        expect(startTalking).not.toHaveBeenCalled();
    });

    it("Alt+Shift+M and Alt+Shift+V switch the microphone and the camera", () => {
        show();
        fireEvent.keyDown(document.body, { code: "KeyM", altKey: true, shiftKey: true });
        fireEvent.keyDown(document.body, { code: "KeyV", altKey: true, shiftKey: true });
        expect(vi.mocked(toggleDevice).mock.calls).toEqual([["microphone"], ["camera"]]);
    });

    it("switches nothing on while connecting", () => {
        show({ phase: "connecting" });
        fireEvent.keyDown(document.body, { code: "KeyM", altKey: true, shiftKey: true });
        expect(toggleDevice).not.toHaveBeenCalled();
    });

    it("names the keys on the button", () => {
        show();
        expect(
            screen.getByRole("button", { name: "Unmute" }).getAttribute("aria-keyshortcuts")
        ).toBe(["Alt", "Shift", "M"].join("+"));
    });
});

describe("devices mid-call (MIP-3962)", () => {
    const devices = [
        { kind: "audioinput", deviceId: "desk", label: "Desk mic" },
        { kind: "videoinput", deviceId: "cam", label: "Front camera" },
    ];
    beforeEach(() => {
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { enumerateDevices: async () => devices },
        });
    });

    it.each([
        ["Choose microphone and speaker", "Desk mic", "audioinput", "desk"],
        ["Choose camera", "Front camera", "videoinput", "cam"],
    ])("%s lists them and switches at once", async (button, name, kind, id) => {
        show({ window: "call" });
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: button }));
        });
        // The default is said by the name of the device it is.
        expect(
            screen
                .getByRole("menuitemradio", { name: `${name} (default)` })
                .getAttribute("aria-checked")
        ).toBe("true");
        fireEvent.click(screen.getByRole("menuitemradio", { name }));
        expect(chooseDevice).toHaveBeenCalledWith(kind, id);
    });
});

describe("reactions and hands (MIP-3964)", () => {
    it("has neither button where the server does not allow it", () => {
        show({ window: "call" }, false);
        expect(screen.queryByRole("button", { name: "React" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Raise hand" })).toBeNull();
    });

    const openReact = () =>
        act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "React" }));
        });

    it("raises and lowers my hand", async () => {
        show({ window: "call" });
        await openReact();
        fireEvent.click(screen.getByRole("menuitem", { name: "Raise hand" }));
        await openReact();
        expect(screen.getByRole("menuitem", { name: "Lower hand" })).toBeTruthy();
        expect(screen.getByTestId("huddle-hands").textContent).toBe("");
        act(() => raiseHand(false));
        expect(screen.getByRole("menuitem", { name: "Raise hand" })).toBeTruthy();
    });

    it("sends a reaction and shows it on my face", async () => {
        show({ window: "call" });
        await openReact();
        fireEvent.click(screen.getByRole("menuitem", { name: "👍" }));
        expect(
            screen.getAllByTestId("huddle-marks").some((mark) => mark.textContent === "👍")
        ).toBe(true);
    });

    it("says who raised a hand, also with the full view closed", () => {
        show();
        act(() => signalsReceived("ann", bytes({ t: "hand", up: true })));
        expect(screen.getByTestId("huddle-hands").textContent).toBe("Ann raised a hand");
        expect(screen.getByTestId("huddle-marks").textContent).toBe("✋");
    });

    it("names the raised hand on the tile", () => {
        show({ window: "call" });
        act(() => signalsReceived("ann", bytes({ t: "hand", up: true })));
        expect(screen.getByRole("listitem", { name: "Ann, hand raised" })).toBeTruthy();
    });
});
