/**
 * Everything of a call in one window (MIP-3974): a short row of controls, one panel beside the
 * pictures with a tab each, and on a phone five buttons with the rest under "More".
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipHoldContext } from "../../../components/ui/AppTooltip";
import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { loadLocale } from "../../../i18n/localeLoaders";
import { withHuddle } from "../../../i18n/sections/huddle";
import { channelService } from "../../../services/channel/channelService";
import { leave, toggleDevice } from "../callController";
import { resetSignals, signalsConnected } from "../callSignals";
import { callState, patchCall, resetCallState, setCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { HuddleAppContext, type HuddleApp } from "../huddleApp";
import { HuddleCall } from "../HuddleCall";
import { MicControl } from "../HuddleControls";
import { HuddleRings } from "../HuddleRings";
import { offerHuddle, resetRings, ringState } from "../ringing";
import type { Call, CallPerson } from "../types";
import { defaultDeviceName } from "../useDevices";

const phone = vi.hoisted(() => ({ is: false }));
// What is put on the call; null while the list is on its way.
const shared = vi.hoisted(() => ({ items: [] as unknown[] | null }));
vi.mock("../../../hooks/common/useIsMobile", () => ({ useIsMobile: () => phone.is }));
vi.mock("../callController", () => ({
    ALONE_ENDS_MS: 600_000,
    chooseDevice: vi.fn(),
    leave: vi.fn(),
    microphoneTrack: vi.fn(() => null),
    rejoin: vi.fn(),
    startSound: vi.fn(),
    startTalking: vi.fn(() => true),
    stopTalking: vi.fn(),
    stayAlone: vi.fn(),
    toggleDevice: vi.fn().mockResolvedValue(null),
}));
vi.mock("../huddle", () => ({ joinHuddle: vi.fn() }));
vi.mock("../huddleApi", () => ({ requestDismiss: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../ringSound", () => ({ startRinging: vi.fn(() => vi.fn()) }));
vi.mock("../browserKind", async (original) => ({
    ...(await original<typeof import("../browserKind")>()),
    canBlur: () => true,
    canShareScreen: () => true,
}));
// The panel's tabs have their own tests: here only which one shows.
vi.mock("../chat/ChatTab", () => ({ ChatTab: () => <div>the chat</div> }));
vi.mock("../together/TogetherTab", () => ({ TogetherTab: () => <div>put on the call</div> }));
vi.mock("../HuddlePeople", () => ({ HuddlePeople: () => <div>the people</div> }));
vi.mock("../together/useShared", () => ({
    useShared: () => ({ items: shared.items, put: vi.fn(), takeOff: vi.fn() }),
}));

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
const app = { myself: { userId: "me" }, open: vi.fn(), notes: [] } as unknown as HuddleApp;

const show = (patch: Partial<Call> = {}, given: HuddleApp | null = app) => {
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
            window: "call",
            ...patch,
        },
    });
    signalsConnected({ canSend: () => true, send: vi.fn(async () => undefined) });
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
                    <HuddleAppContext.Provider value={given}>
                        <button data-huddle-headset="c1" type="button">
                            headset
                        </button>
                        <HuddleCall />
                    </HuddleAppContext.Provider>
                </AvatarContextProvider>
            </MemoryRouter>
        </CssVarsProvider>
    );
};

const row = () => screen.getByTestId("huddle-controls");
const names = () =>
    within(row())
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"));
const open = async (name: string) =>
    act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
    });
const tabs = () => screen.queryAllByRole("tab").map((tab) => tab.textContent);

beforeEach(async () => {
    await loadLocale("en");
    withHuddle({} as never);
    phone.is = false;
    shared.items = [];
    localStorage.clear();
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as never);
    vi.clearAllMocks();
});
afterEach(() => {
    cleanup();
    resetCallState();
    resetSignals();
    resetRings();
    vi.restoreAllMocks();
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
    vi.unstubAllGlobals();
});

describe("on a computer", () => {
    it("has one short row, each button with its word under it", () => {
        show();
        expect(names()).toEqual([
            "Mute",
            "Choose microphone and speaker",
            "Turn camera on",
            "Choose camera",
            "Share screen",
            "React",
            "Leave",
        ]);
        for (const word of ["Mute", "Camera", "Share", "React", "Leave"])
            expect(within(row()).getByText(word)).toBeTruthy();
    });

    it("shows the chat beside the pictures, and the other tabs of the same panel", () => {
        show();
        expect(tabs()).toEqual(["Chat", "People2", "Together"]);
        expect(screen.getByText("the chat")).toBeTruthy();
        fireEvent.click(screen.getByRole("tab", { name: /People/ }));
        expect(screen.getByText("the people")).toBeTruthy();
        expect(screen.queryByText("the chat")).toBeNull();
    });

    it("hides and shows the panel from the header, and remembers that", () => {
        show();
        const toggle = () => screen.getByRole("button", { name: "Chat, people and shared items" });
        expect(toggle().getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(toggle());
        expect(tabs()).toEqual([]);
        expect(toggle().getAttribute("aria-pressed")).toBe("false");
        act(() => patchCall({ window: "bar" }));
        act(() => patchCall({ window: "call" }));
        expect(tabs()).toEqual([]);
    });

    it("has the people alone where the app gives no chat, closed until asked for", () => {
        show({}, null);
        expect(tabs()).toEqual([]);
        fireEvent.click(screen.getByRole("button", { name: "People" }));
        expect(tabs()).toEqual(["People2"]);
    });

    it("lists the backgrounds with the cameras", async () => {
        show();
        await open("Choose camera");
        expect(screen.getByRole("menuitemradio", { name: "Blurred background" })).toBeTruthy();
        fireEvent.click(screen.getByRole("menuitemradio", { name: "Blurred background" }));
        expect(localStorage.getItem("genos-huddle-settings")).toContain('"background":"blur"');
    });
});

describe("on a phone", () => {
    beforeEach(() => {
        phone.is = true;
    });

    it("has five buttons, with the panel closed", () => {
        show();
        expect(names()).toEqual(["Mute", "Turn camera on", "Chat", "More", "Leave"]);
        expect(tabs()).toEqual([]);
        fireEvent.click(screen.getByRole("button", { name: "Chat" }));
        expect(screen.getByText("the chat")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Chat" }));
        expect(tabs()).toEqual([]);
    });

    it("keeps the rest under More", async () => {
        show();
        await open("More");
        for (const name of ["👍", "Raise hand", "People", "Together", "Share screen"])
            expect(screen.getByRole("menuitem", { name })).toBeTruthy();
        expect(screen.getByRole("menuitemradio", { name: "Blurred background" })).toBeTruthy();
        fireEvent.click(screen.getByRole("menuitem", { name: "Share screen" }));
        expect(toggleDevice).toHaveBeenCalledWith("screen");
    });

    it("opens the panel at the tab chosen under More", async () => {
        show();
        await open("More");
        fireEvent.click(screen.getByRole("menuitem", { name: "People" }));
        expect(callState().call?.panel).toBe("people");
        expect(screen.getByText("the people")).toBeTruthy();
    });

    it("marks the chat button while the chat has something unread", () => {
        const channels = new Map([["c1", { unreadCount: 2 }]]);
        vi.spyOn(channelService, "getSnapshot").mockReturnValue({ channels } as never);
        show();
        expect(within(row()).getByTestId("huddle-new")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Chat, something new" }));
        expect(within(row()).queryByTestId("huddle-new")).toBeNull();
    });
});

describe("a button's tooltip", () => {
    const tooltip = (coarse: boolean) => {
        vi.stubGlobal("matchMedia", (query: string) => ({
            matches: coarse && query.includes("coarse"),
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
        }));
        render(
            <CssVarsProvider>
                <TooltipHoldContext.Provider value>
                    <MicControl
                        call={{ phase: "connected", people: [person("me")] } as unknown as Call}
                        onToggle={() => {}}
                    />
                </TooltipHoldContext.Provider>
            </CssVarsProvider>
        );
        return screen.getByRole("button", { name: "Mute" }).getAttribute("title");
    };

    it("names the keys where there is a keyboard", () => {
        expect(tooltip(false)).toContain("Alt+Shift+M");
    });

    it("says what it does, and no keys, on a touch screen", () => {
        expect(tooltip(true)).toBe("Mute");
    });
});

describe("something new", () => {
    const fromAnn = { kind: "task", taskId: 7, sharedBy: "ann" };

    it("is dotted on the tab it came to", () => {
        shared.items = [fromAnn];
        show();
        const tab = screen.getByRole("tab", { name: /Together/ });
        expect(within(tab).getByTestId("huddle-new")).toBeTruthy();
        fireEvent.click(tab);
        expect(screen.queryByTestId("huddle-new")).toBeNull();
    });

    it("is said by the button that leads to it, not only shown", () => {
        phone.is = true;
        shared.items = [fromAnn];
        show();
        expect(names()).toContain("Chat, something new");
    });

    it("keeps the tab I chose while the list is on its way", () => {
        shared.items = null;
        show({ panel: "together" });
        expect(screen.getByText("put on the call")).toBeTruthy();
        expect(screen.queryByText("the chat")).toBeNull();
    });
});

describe("stop sharing from More", () => {
    it("stays open to me while the call reconnects", async () => {
        phone.is = true;
        show({
            phase: "reconnecting",
            people: [person("ann"), person("me", { screen: {} as never })],
        });
        await open("More");
        const stop = screen.getByRole("menuitem", { name: "Stop sharing" });
        expect(stop.getAttribute("aria-disabled")).not.toBe("true");
        fireEvent.click(stop);
        expect(toggleDevice).toHaveBeenCalledWith("screen");
    });
});

describe("after Leave", () => {
    it("the keyboard goes to the chat's headset", () => {
        vi.useFakeTimers();
        vi.mocked(leave).mockImplementation(() => setCallState({ call: null }));
        show();
        fireEvent.click(screen.getByRole("button", { name: "Leave" }));
        act(() => void vi.runAllTimers());
        expect(document.activeElement).toBe(screen.getByRole("button", { name: "headset" }));
        vi.useRealTimers();
    });
});

describe("the computer's default device", () => {
    const device = (kind: string, deviceId: string, label: string, groupId = "") =>
        ({ kind, deviceId, label, groupId }) as MediaDeviceInfo;

    it("is named by the device it stands for", () => {
        const devices = [
            device("audioinput", "default", "Default - Desk mic", "g2"),
            device("audioinput", "a", "Laptop mic", "g1"),
            device("audioinput", "b", "Desk mic", "g2"),
            device("videoinput", "c", "Front camera"),
        ];
        expect(defaultDeviceName(devices, "audioinput")).toBe("Desk mic");
        expect(defaultDeviceName(devices, "videoinput")).toBe("Front camera");
        expect(defaultDeviceName(devices, "audiooutput")).toBe("");
    });

    it("keeps the browser's words where no device matches, without its own 'Default'", () => {
        const devices = [device("audiooutput", "default", "Default - Speakers", "g9")];
        expect(defaultDeviceName(devices, "audiooutput")).toBe("Speakers");
    });
});

const annCalls = () =>
    act(() =>
        offerHuddle(
            {
                huddleId: "h2",
                channelId: "c2",
                channelKind: 1,
                participants: [{ id: "p-ann", userId: "ann" }],
            },
            "me",
            0,
            true
        )
    );

describe("somebody calls while the call is in the mini window", () => {
    let opened: Window;
    beforeEach(() => {
        vi.stubGlobal("documentPictureInPicture", {
            requestWindow: () => {
                const frame = document.body.appendChild(document.createElement("iframe"));
                opened = frame.contentWindow as Window;
                return Promise.resolve(opened);
            },
        });
    });

    const openMini = async () => {
        show();
        await open("Open mini window");
        annCalls();
        return within(opened.document.body);
    };

    it("says who, there too, with Join", async () => {
        const mini = await openMini();
        expect(mini.getByRole("alert").textContent).toContain("Ann is calling you");
        fireEvent.click(mini.getByRole("button", { name: "Join" }));
        expect(joinHuddle).toHaveBeenCalledWith("c2", "Ann");
    });

    it("Not now ends it", async () => {
        const mini = await openMini();
        fireEvent.click(mini.getByRole("button", { name: "Not now" }));
        expect(ringState().rings).toEqual([]);
        expect(mini.queryByRole("alert")).toBeNull();
    });
});

describe("the card of a ringing call", () => {
    it("stands under the chat's header, clear of its headset", () => {
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
            width: 32,
            top: 90,
            bottom: 122,
        } as DOMRect);
        render(
            <CssVarsProvider>
                <AvatarContextProvider
                    value={{ myself: { userId: "me" }, teamMemberProfiles: {} } as never}
                >
                    <button data-huddle-headset="c2" type="button">
                        headset
                    </button>
                    <HuddleRings accessToken="t" />
                </AvatarContextProvider>
            </CssVarsProvider>
        );
        annCalls();
        const cards = screen.getByRole("region", { name: "Huddle calls" });
        expect(cards.style.getPropertyValue("--huddle-below")).toBe("130px");
    });
});
