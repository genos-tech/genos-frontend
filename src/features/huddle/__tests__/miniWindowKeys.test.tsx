/** The call's keys and marks in the mini window, which is a second window (MIP-3963, MIP-3964). */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { loadLocale } from "../../../i18n/localeLoaders";
import { withHuddle } from "../../../i18n/sections/huddle";
import { startTalking, stopTalking, toggleDevice } from "../callController";
import { resetCallState, setCallState } from "../callStore";
import { HuddleCall } from "../HuddleCall";
import type { CallPerson } from "../types";

vi.mock("../callController", () => ({
    ALONE_ENDS_MS: 600_000,
    chooseDevice: vi.fn(),
    leave: vi.fn(),
    microphoneTrack: vi.fn().mockReturnValue(null),
    rejoin: vi.fn(),
    startSound: vi.fn(),
    startTalking: vi.fn().mockReturnValue(true),
    stopTalking: vi.fn(),
    stayAlone: vi.fn(),
    toggleDevice: vi.fn().mockResolvedValue(null),
}));

const person = (id: string): CallPerson => ({
    id,
    userId: id,
    isMe: id === "me",
    speaking: false,
    micOn: false,
    camera: null,
    screen: null,
});

let opened: Window;

beforeEach(async () => {
    await loadLocale("en");
    withHuddle({} as never);
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.stubGlobal("documentPictureInPicture", {
        requestWindow: () => {
            const frame = document.body.appendChild(document.createElement("iframe"));
            opened = frame.contentWindow as Window;
            return Promise.resolve(opened);
        },
    });
    vi.mocked(startTalking).mockClear();
    vi.mocked(stopTalking).mockClear();
    vi.mocked(toggleDevice).mockClear();
});
afterEach(() => {
    cleanup();
    resetCallState();
    vi.unstubAllGlobals();
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
});

it("hears Space and the chords in the mini window", async () => {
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
            people: [person("ann"), person("me")],
            problem: null,
            soundBlocked: false,
            fullView: false,
        },
    });
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <AvatarContextProvider
                    value={{ myself: { userId: "me" }, teamMemberProfiles: {} } as never}
                >
                    <HuddleCall />
                </AvatarContextProvider>
            </MemoryRouter>
        </CssVarsProvider>
    );
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Open mini window" }));
    });

    fireEvent.keyDown(opened.document.body, { key: " ", code: "Space" });
    expect(startTalking).toHaveBeenCalledTimes(1);
    fireEvent.keyUp(opened.document.body, { key: " ", code: "Space" });
    expect(stopTalking).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(opened.document.body, {
        key: "M",
        code: "KeyM",
        altKey: true,
        shiftKey: true,
    });
    expect(toggleDevice).toHaveBeenCalledWith("microphone");

    // Space on one of its buttons presses that button.
    const leave = opened.document.querySelector("button") as HTMLElement;
    fireEvent.keyDown(leave, { key: " ", code: "Space" });
    expect(startTalking).toHaveBeenCalledTimes(1);
});
