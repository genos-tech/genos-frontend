/**
 * A call has exactly one window at a time (MIP-3973): the call window, the line at the top or the
 * mini window.
 */
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { BrowserRouter, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { loadLocale } from "../../../i18n/localeLoaders";
import { withHuddle } from "../../../i18n/sections/huddle";
import { channelService } from "../../../services/channel/channelService";
import type { ChannelMember } from "../../../types/channel";
import { leave, rejoin, startSound, stayAlone, toggleDevice } from "../callController";
import { callState, patchCall, resetCallState, setCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { HuddleCall } from "../HuddleCall";
import { setHuddleSession } from "../liveHuddles";
import type { Call, CallPerson } from "../types";

vi.mock("../callController", () => ({
    ALONE_ENDS_MS: 600_000,
    leave: vi.fn(),
    rejoin: vi.fn(),
    startSound: vi.fn(),
    stayAlone: vi.fn(),
    toggleDevice: vi.fn().mockResolvedValue(null),
}));
vi.mock("../../admin/services/getMyProfile", () => ({
    getMyProfile: vi.fn().mockResolvedValue({ isDemo: false }),
}));

const NOW = new Date("2026-12-26T09:00:00Z").getTime();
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
const aCall = (patch: Partial<Call> = {}): Call => ({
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
    window: "call",
    ...patch,
});

let go: ReturnType<typeof useNavigate>;
let openDialog: (open: boolean) => void;
const Page = () => {
    go = useNavigate();
    const [dialog, setDialog] = useState(false);
    openDialog = setDialog;
    return (
        <>
            <button type="button">in the page</button>
            <HuddleCall />
            <ModalFrame open={dialog} title="Settings" onClose={() => setDialog(false)}>
                <input aria-label="Name" />
            </ModalFrame>
        </>
    );
};

const show = (patch: Partial<Call> = {}) => {
    setCallState({ call: aCall(patch) });
    return render(
        <CssVarsProvider>
            <BrowserRouter>
                <AvatarContextProvider
                    value={
                        {
                            myself: { userId: "me", userName: "Sam" },
                            teamMemberProfiles: { ann: { userId: "ann", userName: "Ann" } },
                        } as never
                    }
                >
                    <Page />
                </AvatarContextProvider>
            </BrowserRouter>
        </CssVarsProvider>
    );
};

/** The browser's window, as a second document of the same test page. */
const fakeWindow = () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    const win = frame.contentWindow as Window;
    Object.defineProperty(win, "close", {
        configurable: true,
        value: vi.fn(() => {
            win.dispatchEvent(new Event("pagehide"));
            frame.remove();
        }),
    });
    return win;
};
const requestWindow = vi.fn();
let opened: Window;
const offerMiniWindows = () => {
    requestWindow.mockImplementation(() => {
        opened = fakeWindow();
        return Promise.resolve(opened);
    });
    vi.stubGlobal("documentPictureInPicture", { requestWindow });
};

const fullView = () => screen.queryByTestId("huddle-full-view");
const bar = () => screen.queryByTestId("huddle-bar");
const miniShown = () => !!opened?.frameElement?.isConnected;
/** Which of the three is drawn. */
const shown = () =>
    [fullView() && "call", bar() && "bar", miniShown() && "mini"].filter(Boolean).join("+");
const inCall = () => within(fullView()!);
const inBar = () => within(bar()!);
const inMini = () => within(opened.document.body);
const click = async (scope: ReturnType<typeof within>, name: string) => {
    await act(async () => {
        fireEvent.click(scope.getByRole("button", { name }));
    });
};
const openMini = () => click(within(document.body), "Open mini window");
const focused = () => document.activeElement?.getAttribute("aria-label");

beforeEach(() => {
    vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
    window.history.replaceState(null, "", "/a");
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.mocked(toggleDevice).mockReset().mockResolvedValue(null);
    for (const fn of [leave, rejoin, startSound, stayAlone]) vi.mocked(fn).mockClear();
    requestWindow.mockReset();
    opened = undefined as never;
});
afterEach(() => {
    cleanup();
    resetCallState();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
});

describe("one window at a time", () => {
    it("the call window: no line above it, and no room kept for one", () => {
        show();
        expect(shown()).toBe("call");
        expect(document.documentElement.style.getPropertyValue("--huddle-bar-h")).toBe("");
    });

    it("minimized: the line only", async () => {
        show();
        await click(inCall(), "Minimize");
        expect(shown()).toBe("bar");
        expect(callState().call?.window).toBe("bar");
        await click(inBar(), "Open call window");
        expect(shown()).toBe("call");
    });

    it("Escape minimizes", () => {
        show();
        fireEvent.keyDown(fullView()!, { key: "Escape" });
        expect(shown()).toBe("bar");
    });

    it("following a link to another page minimizes", async () => {
        show();
        await act(async () => go("/b"));
        expect(shown()).toBe("bar");
    });

    it("a join that goes to its chat at the same moment keeps the call window", async () => {
        show({ window: "bar" });
        await act(async () => {
            go("/b");
            await joinHuddle("c1", "general");
        });
        expect(shown()).toBe("call");
        await act(async () => go("/c"));
        expect(shown()).toBe("bar");
    });

    it("a redirect that replaces the page is not a link followed", async () => {
        show();
        await act(async () => go("/b", { replace: true }));
        expect(shown()).toBe("call");
    });

    it("a link back to where it opened is followed after a redirect too", async () => {
        show();
        await act(async () => go("/b", { replace: true }));
        await act(async () => go("/a"));
        expect(shown()).toBe("bar");
    });

    it("the headset of my chat opens the call window from the line", async () => {
        show({ window: "bar" });
        await act(async () => joinHuddle("c1", "general"));
        expect(shown()).toBe("call");
    });

    it("sharing a screen from the line opens the call window", async () => {
        // A browser that can share a screen.
        vi.stubGlobal("navigator", {
            ...window.navigator,
            userAgent: window.navigator.userAgent,
            mediaDevices: { getDisplayMedia: vi.fn() },
        });
        show({ window: "bar" });
        vi.mocked(toggleDevice).mockImplementation(async () => {
            patchCall({
                people: [person("me", { screen: { attach: vi.fn(), detach: vi.fn() } })],
            });
            return null;
        });
        await click(inBar(), "Share screen");
        expect(shown()).toBe("call");
    });
});

describe("the mini window takes the others' place", () => {
    beforeEach(offerMiniWindows);

    it.each(["call", "bar"] as const)(
        "opened from the %s: nothing else is drawn",
        async (from) => {
            show({ window: from });
            await openMini();
            expect(shown()).toBe("mini");
            expect(callState().call?.window).toBe("mini");
            expect(document.documentElement.style.getPropertyValue("--huddle-bar-h")).toBe("");
        }
    );

    it.each(["call", "bar"] as const)("refused by the browser: the %s stays", async (from) => {
        requestWindow.mockRejectedValue(new Error("NotAllowedError"));
        show({ window: from });
        await openMini();
        expect(shown()).toBe(from);
    });

    it("closed with the browser's own button: the line, and the call goes on", async () => {
        show();
        await openMini();
        act(() => opened.close());
        expect(shown()).toBe("bar");
        expect(leave).not.toHaveBeenCalled();
    });

    it("'Open call window' brings the call window and the tab forward", async () => {
        const forward = vi.spyOn(window, "focus").mockImplementation(() => {});
        show();
        await openMini();
        await click(inMini(), "Open call window");
        expect(shown()).toBe("call");
        expect(forward).toHaveBeenCalled();
    });

    it("the headset of my chat opens the call window and closes it", async () => {
        show();
        await openMini();
        await act(async () => joinHuddle("c1", "general"));
        expect(shown()).toBe("call");
    });

    it("stays through a reconnect", async () => {
        show();
        await openMini();
        act(() => patchCall({ phase: "reconnecting", brokenAt: NOW }));
        expect(shown()).toBe("mini");
        act(() => patchCall({ phase: "connected", brokenAt: null }));
        expect(shown()).toBe("mini");
    });

    it("another call in its place shows the call window", async () => {
        show();
        await openMini();
        act(() => setCallState({ call: null }));
        expect(shown()).toBe("");
        act(() => setCallState({ call: aCall({ channelId: "c2" }) }));
        expect(shown()).toBe("call");
    });

    it("is not offered where the browser has none, such as a phone", () => {
        vi.stubGlobal("documentPictureInPicture", undefined);
        show();
        expect(screen.queryByRole("button", { name: "Open mini window" })).toBeNull();
    });
});

describe("the mini window says what the line says, with its button", () => {
    beforeEach(offerMiniWindows);
    const said = () => inMini().getByRole("status").textContent;

    it("alone: the time left, and 'Stay'", async () => {
        show({ aloneSince: NOW - 61_000, people: [person("me")] });
        await openMini();
        expect(said()).toContain("Only you are here. Ends in 9 min");
        await click(inMini(), "Stay");
        expect(stayAlone).toHaveBeenCalled();
    });

    it("the sound is kept off: 'Turn on sound'", async () => {
        show({ soundBlocked: true });
        await openMini();
        await click(inMini(), "Turn on sound");
        expect(startSound).toHaveBeenCalled();
    });

    it("a refused microphone: 'How to allow' goes to the call window and opens the steps", async () => {
        const forward = vi.spyOn(window, "focus").mockImplementation(() => {});
        show({ problem: { device: "microphone", trouble: "blocked" } });
        await openMini();
        await click(inMini(), "How to allow");
        expect(callState().call?.window).toBe("call");
        expect(miniShown()).toBe(false);
        expect(forward).toHaveBeenCalled();
        expect(screen.getByRole("dialog").textContent).toContain("Turn on Microphone and Camera");
    });

    it("another trouble: 'Try again', and the message can be closed", async () => {
        show({ problem: { device: "camera", trouble: "busy" } });
        await openMini();
        await click(inMini(), "Try again");
        expect(toggleDevice).toHaveBeenCalledWith("camera");
        await click(inMini(), "Close message");
        expect(said()).toBe("");
    });

    it("a lost connection: 'Rejoin' after 30 seconds", async () => {
        show({ phase: "lost", brokenAt: NOW - 31_000 });
        await openMini();
        expect(said()).toContain("Connection lost.");
        await click(inMini(), "Rejoin");
        expect(rejoin).toHaveBeenCalled();
        expect(shown()).toBe("mini");
    });

    it("ringing", async () => {
        show({
            chatName: "Ann",
            people: [person("me")],
            aloneSince: NOW,
            ringingUntil: NOW + 30_000,
        });
        await openMini();
        expect(said()).toBe("Ringing Ann…");
    });

    it("moved to another device: it closes, and the line says so", async () => {
        show();
        await openMini();
        act(() => patchCall({ phase: "moved", people: [], window: "bar" }));
        expect(shown()).toBe("bar");
        expect(inBar().getByRole("status").textContent).toContain("on your other device");
    });
});

describe("a shared screen in the mini window", () => {
    beforeEach(offerMiniWindows);
    const track = () => ({ attach: vi.fn(), detach: vi.fn() });

    it("another person's screen is the large picture", async () => {
        const screenTrack = track();
        show({ window: "bar", people: [person("ann", { screen: screenTrack }), person("me")] });
        await openMini();
        expect(inMini().getByText("Ann's screen")).toBeTruthy();
        expect(screenTrack.attach).toHaveBeenCalledTimes(1);
        const shownOn = screenTrack.attach.mock.calls[0][0] as HTMLElement;
        expect(shownOn.ownerDocument).toBe(opened.document);
        expect(inMini().getAllByRole("listitem")).toHaveLength(2);
    });

    it("my own is a note with a way to stop, not my screen again", async () => {
        const screenTrack = track();
        show({ window: "bar", people: [person("ann"), person("me", { screen: screenTrack })] });
        await openMini();
        expect(inMini().getByText("You are sharing your screen")).toBeTruthy();
        expect(screenTrack.attach).not.toHaveBeenCalled();
        await click(inMini(), "Stop sharing");
        expect(toggleDevice).toHaveBeenCalledWith("screen");
    });
});

describe("the call window's header", () => {
    it("has the chat, the time, 'Minimize' and 'Open mini window'", () => {
        offerMiniWindows();
        show();
        const view = inCall();
        expect(fullView()!.textContent).toContain("general");
        expect(view.getByRole("timer").textContent).toBe("12:04");
        expect(view.getByRole("button", { name: "Minimize" })).toBeTruthy();
        expect(view.getByRole("button", { name: "Open mini window" })).toBeTruthy();
    });

    it("keeps the name and the time when a message shows", async () => {
        show({ soundBlocked: true });
        expect(fullView()!.textContent).toContain("general");
        expect(inCall().getByRole("timer")).toBeTruthy();
        expect(inCall().getByRole("status").textContent).toContain("keeps the sound off");
        await click(inCall(), "Turn on sound");
        expect(startSound).toHaveBeenCalled();
    });

    it("offers 'Stay' when I am alone", async () => {
        show({ aloneSince: NOW - 61_000, people: [person("me")] });
        await click(inCall(), "Stay");
        expect(stayAlone).toHaveBeenCalled();
    });
});

describe("the cards of other calls", () => {
    const headerHeight = () =>
        document.documentElement.style.getPropertyValue("--huddle-call-header-h");

    it("are told how tall the header is, for as long as it is there", async () => {
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(49);
        show();
        expect(headerHeight()).toBe("49px");
        await click(inCall(), "Minimize");
        expect(headerHeight()).toBe("");
    });
});

describe("alone in a call that rings", () => {
    const ringing = (patch: Partial<Call> = {}) => {
        const member = (userId: string): ChannelMember => ({
            id: `m-${userId}`,
            userId,
            user: {
                userId,
                userName: userId,
                userEmail: `${userId}@example.com`,
                avatarImgPath: "",
                isSystemUser: false,
            } as ChannelMember["user"],
            role: "member",
            tsJoined: "",
        });
        channelService.handleChannelMembersReplaced("c1", [member("me"), member("ann")]);
        setHuddleSession({ accessToken: "t", userId: "me" });
        show({
            chatName: "Ann",
            people: [person("me")],
            aloneSince: NOW,
            ringingUntil: NOW + 30_000,
            ...patch,
        });
    };

    it("shows the person called in the middle, then that they did not answer yet", async () => {
        ringing();
        const middle = () => screen.getByTestId("huddle-calling");
        expect(middle().textContent).toContain("Ringing Ann…");
        await act(async () => vi.advanceTimersByTime(31_000));
        expect(middle().textContent).toContain("Ann didn't answer yet");
        // My own picture, small beside it.
        expect(within(middle()).getAllByRole("listitem")).toHaveLength(1);
    });

    it("says it once to a screen reader", () => {
        ringing();
        expect(screen.getByTestId("huddle-calling").getAttribute("aria-hidden")).toBeNull();
        expect(inCall().getByRole("status").textContent).toBe("Ringing Ann…");
    });

    it("shows my screen instead once I share it", () => {
        ringing({
            people: [person("me", { screen: { attach: vi.fn(), detach: vi.fn() } })],
        });
        expect(screen.queryByTestId("huddle-calling")).toBeNull();
        expect(inCall().getByRole("button", { name: "Stop sharing" })).not.toBeNull();
    });

    it("goes once somebody is there", () => {
        ringing();
        act(() => patchCall({ people: [person("ann"), person("me")], ringingUntil: null }));
        expect(screen.queryByTestId("huddle-calling")).toBeNull();
    });
});

describe("a dialog over the call window", () => {
    it("has the line above it, so I can still mute and leave", async () => {
        show();
        await act(async () => openDialog(true));
        expect(bar()).toBeTruthy();
        await click(inBar(), "Mute");
        expect(toggleDevice).toHaveBeenCalledWith("microphone");
        expect(inBar().getByRole("button", { name: "Leave" })).toBeTruthy();
        expect(inBar().queryByRole("button", { name: "Open call window" })).toBeNull();
        await act(async () => openDialog(false));
        expect(shown()).toBe("call");
    });
});

describe("the keyboard", () => {
    it("goes to the window that opens, and back when it closes", async () => {
        show({ window: "bar" });
        act(() => inBar().getByRole("button", { name: "Open call window" }).focus());
        await click(inBar(), "Open call window");
        expect(focused()).toBe("Huddle in general");
        await click(inCall(), "Minimize");
        expect(focused()).toBe("Open call window");
    });

    it("goes into the mini window, and to the line when it closes", async () => {
        offerMiniWindows();
        show();
        await openMini();
        expect(opened.document.activeElement?.getAttribute("aria-label")).toBe(
            "Huddle in general"
        );
        await act(async () => opened.close());
        expect(focused()).toBe("Open call window");
    });
});

describe("its words", () => {
    it("are in all seven languages, one for each action", async () => {
        const english = new Set<string>();
        const locales = ["en", "ja", "zh", "es", "fr", "hi", "ar"] as const;
        for (const locale of locales) {
            const { controls } = withHuddle(await loadLocale(locale)).huddle;
            const said = [controls.minimize, controls.openCall, controls.openMini];
            for (const text of said) expect(text, locale).toBeTruthy();
            expect(new Set(said).size).toBe(3);
            english.add(said.join("|"));
        }
        expect(english.size).toBe(locales.length);
    });
});
