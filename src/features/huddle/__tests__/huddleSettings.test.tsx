/** MIP-3896: what this computer keeps about huddles, the Settings section and the check before
 *  joining. */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "../../../components/ui/feedback/toastStore";
import { NotificationsContext } from "../../../services/notifications/notificationsContextState";
import * as browser from "../browserKind";
import { enter } from "../callController";
import { callState, resetCallState, setCallState } from "../callStore";
import { HuddlePreview } from "../HuddlePreview";
import { HuddleSettingsSection } from "../HuddleSettingsSection";
import { liveHuddleIn, useLiveHuddle } from "../liveHuddles";
import { DEFAULT_PREFS, huddlePrefs, saveHuddlePrefs } from "../prefs";
import { playRing } from "../ringSound";

vi.mock("../callController", () => ({ enter: vi.fn() }));
vi.mock("../ringSound", () => ({ playRing: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../liveHuddles", () => ({ liveHuddleIn: vi.fn(), useLiveHuddle: vi.fn() }));

const setSubCategoryEnabled = vi.fn();
const notifications = (patch: object = {}) =>
    ({
        preferences: {
            masterEnabled: true,
            enableChats: true,
            categorySettings: {},
            ...patch,
        },
        setSubCategoryEnabled,
    }) as never;

const stop = vi.fn();
const getUserMedia = vi.fn(async (_wanted: unknown) => ({ getTracks: () => [{ stop }] }));
const device = (kind: string, deviceId: string, label: string) => ({ kind, deviceId, label });

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    resetCallState();
    Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
            getUserMedia,
            enumerateDevices: vi.fn(async () => [
                device("audioinput", "default", "Default"),
                device("audioinput", "desk", "Desk microphone"),
                device("videoinput", "cam", "Webcam"),
            ]),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        },
    });
});
afterEach(cleanup);

const section = (context = notifications()) =>
    render(
        <CssVarsProvider>
            <NotificationsContext.Provider value={context}>
                <HuddleSettingsSection />
            </NotificationsContext.Provider>
        </CssVarsProvider>
    );
const toggle = (name: string) => screen.getByRole("switch", { name });
const settle = () => act(async () => undefined);
beforeEach(() => {
    // What the window reads while it is open is the same list.
    vi.mocked(useLiveHuddle).mockImplementation((channelId) => liveHuddleIn(channelId));
});

describe("what this computer keeps", () => {
    it("starts with the microphone on, the camera off, the check on and 720p", () => {
        expect(huddlePrefs()).toEqual(DEFAULT_PREFS);
        expect(huddlePrefs()).toMatchObject({
            joinMicrophone: true,
            joinCamera: false,
            checkOnJoin: true,
            videoQuality: "standard",
            noiseRemoval: true,
        });
    });

    it("takes what is stored, and only what it understands", () => {
        localStorage.setItem(
            "genos-huddle-settings",
            JSON.stringify({
                joinCamera: true,
                checkOnJoin: "no",
                videoQuality: "8k",
                ringSound: "horn",
                other: 1,
            })
        );
        expect(huddlePrefs()).toEqual({ ...DEFAULT_PREFS, joinCamera: true });
        localStorage.setItem("genos-huddle-settings", "{not json");
        expect(huddlePrefs()).toEqual(DEFAULT_PREFS);
    });
});

describe("Settings → Huddles", () => {
    it("every switch is kept, and shows it", async () => {
        section();
        await settle();
        for (const [name, key] of [
            ["Join with your microphone on", "joinMicrophone"],
            ["Join with your camera on", "joinCamera"],
            ["Check before you join", "checkOnJoin"],
            ["Remove background noise", "noiseRemoval"],
        ] as const) {
            const before = huddlePrefs()[key];
            fireEvent.click(toggle(name));
            expect(huddlePrefs()[key]).toBe(!before);
            expect((toggle(name) as HTMLInputElement).checked).toBe(!before);
        }
    });

    it("the ring and the group notice are the account's notification settings", async () => {
        section();
        await settle();
        fireEvent.click(toggle("Ring when someone calls you in a direct message"));
        expect(setSubCategoryEnabled).toHaveBeenCalledWith("huddle_ring", false);
        fireEvent.click(toggle("Tell you when a huddle starts in a group or channel"));
        expect(setSubCategoryEnabled).toHaveBeenCalledWith("huddle_start", false);
    });

    it.each([{ masterEnabled: false }, { enableChats: false }])(
        "says why they are off with %o",
        async (patch) => {
            section(notifications(patch));
            await settle();
            const ring = toggle("Ring when someone calls you in a direct message");
            expect((ring as HTMLInputElement).disabled).toBe(true);
            expect((ring as HTMLInputElement).checked).toBe(false);
            expect(screen.getByText("Your notification settings turn these off.")).toBeTruthy();
        }
    );

    it("the microphone is opened only for a test, and let go when the page is left", async () => {
        saveHuddlePrefs({ microphone: "desk", noiseRemoval: false });
        const view = section();
        await settle();
        expect(getUserMedia).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Test microphone" }));
        await settle();
        expect(getUserMedia).toHaveBeenCalledWith({
            audio: { deviceId: "desk", noiseSuppression: false, echoCancellation: true },
        });
        expect(screen.getByRole("img", { name: "Microphone level" })).toBeTruthy();
        view.unmount();
        expect(stop).toHaveBeenCalled();
    });

    it("a refused camera says so", async () => {
        getUserMedia.mockRejectedValueOnce({ name: "NotAllowedError" });
        section();
        await settle();
        fireEvent.click(screen.getByRole("button", { name: "Test camera" }));
        await settle();
        expect(screen.getByRole("alert").textContent).toBe("Genos can't use your camera");
    });

    it("says it where the browser cannot choose a speaker", async () => {
        section();
        await settle();
        expect(screen.getByText("This browser picks the speaker itself.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Play test sound" }));
        expect(playRing).toHaveBeenCalledWith("chime", "");
    });

    it("plays the ring sound", async () => {
        saveHuddlePrefs({ ringSound: "bell" });
        section();
        await settle();
        fireEvent.click(screen.getByRole("button", { name: "Listen" }));
        expect(playRing).toHaveBeenCalledWith("bell", "");
        await settle();
    });

    it("video quality is chosen and kept", async () => {
        section();
        await settle();
        fireEvent.click(screen.getByRole("combobox", { name: "Video quality" }));
        fireEvent.click(screen.getByRole("option", { name: "High quality (1080p)" }));
        expect(huddlePrefs().videoQuality).toBe("high");
    });

    it("live captions are only announced: nothing to switch or press", async () => {
        section();
        await settle();
        const card = screen.getByText("Live captions").closest(".MuiSheet-root") as HTMLElement;
        expect(card.textContent).toContain("Coming");
        expect(card.querySelector("input, button, a")).toBeNull();
    });
});

describe("the window before a huddle", () => {
    const preview = () => {
        setCallState({ preview: { channelId: "c1", chatName: "Design" } });
        return render(
            <CssVarsProvider>
                <HuddlePreview channelId="c1" chatName="Design" />
            </CssVarsProvider>
        );
    };
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

    it("says Start when nobody is in, and Join when somebody is", async () => {
        const view = preview();
        await settle();
        expect(screen.getByRole("heading", { name: "Start a huddle" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Start" })).toBeTruthy();
        view.unmount();
        vi.mocked(liveHuddleIn).mockReturnValue({ participants: [{}] } as never);
        preview();
        await settle();
        expect(screen.getByRole("heading", { name: "Join the huddle" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Join" })).toBeTruthy();
        vi.mocked(liveHuddleIn).mockReset();
    });

    it("has the speaker test and the video quality", async () => {
        preview();
        await settle();
        click("Play test sound");
        expect(playRing).toHaveBeenCalledWith("chime", "");
        await settle();
        fireEvent.click(screen.getByRole("combobox", { name: "Video quality" }));
        fireEvent.click(screen.getByRole("option", { name: "Low quality (360p)" }));
        expect(huddlePrefs().videoQuality).toBe("low");
        expect(enter).not.toHaveBeenCalled();
    });

    it("offers none, blur and the pictures, and keeps the choice", async () => {
        vi.spyOn(browser, "canBlur").mockReturnValue(true);
        preview();
        await settle();
        fireEvent.click(screen.getByRole("combobox", { name: "Background" }));
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
            "None",
            "Blurred background",
            "Bookshelves",
            "Window",
            "Hills at dusk",
            "Soft colors",
        ]);
        fireEvent.click(screen.getByRole("option", { name: "Hills at dusk" }));
        expect(huddlePrefs().background).toBe("hills");
        vi.restoreAllMocks();
    });

    it("says so where the browser cannot change the background", async () => {
        saveHuddlePrefs({ background: "hills" });
        preview();
        await settle();
        const list = screen.getByRole("combobox", { name: "Background" });
        expect(list).toHaveProperty("disabled", true);
        expect(list.textContent).toBe("None");
        expect(screen.getByText("This browser can't change your background.")).toBeTruthy();
    });

    it("goes in with what was chosen here", async () => {
        preview();
        await settle();
        click("Turn camera on");
        click("Mute");
        click("Start");
        expect(enter).toHaveBeenCalledWith("c1", "Design", { microphone: false, camera: true });
    });

    it("cancel goes nowhere, and lets the microphone go", async () => {
        const view = preview();
        await settle();
        click("Cancel");
        expect(callState().preview).toBeNull();
        expect(enter).not.toHaveBeenCalled();
        view.unmount();
        expect(stop).toHaveBeenCalled();
    });

    it("never starts a new call in place of one that ended meanwhile", async () => {
        vi.mocked(liveHuddleIn).mockReturnValue({ participants: [{}] } as never);
        const said = vi.spyOn(toast, "neutral").mockReturnValue("");
        preview();
        await settle();
        vi.mocked(liveHuddleIn).mockReset();
        click("Join");
        expect(enter).not.toHaveBeenCalled();
        expect(said).toHaveBeenCalledWith("The huddle ended.", { id: "huddle" });
        expect(callState().preview).toBeNull();
    });
});

/** MIP-3897, MIP-3956. jsdom has no WebGL, so what the browser can do is told here. */
describe("Settings → Huddles: background", () => {
    const list = () => screen.getByRole("combobox", { name: "Background" });
    const pictures = () => document.querySelectorAll("img");

    it("says so where the browser cannot do it", async () => {
        section();
        await settle();
        expect(list()).toHaveProperty("disabled", true);
        expect(screen.getByText("This browser can't change your background.")).toBeTruthy();
    });

    it("is none until chosen, and no picture is loaded before", async () => {
        vi.spyOn(browser, "canBlur").mockReturnValue(true);
        section();
        await settle();
        expect(list().textContent).toBe("None");
        fireEvent.click(list());
        expect(pictures()).toHaveLength(0);
        fireEvent.click(screen.getByRole("option", { name: "Window" }));
        expect(huddlePrefs().background).toBe("window");
        expect(pictures()).toHaveLength(1);
        expect(pictures()[0].getAttribute("src")).toContain("window");
        vi.restoreAllMocks();
    });

    it("keeps a blur that was chosen as a switch", () => {
        localStorage.setItem("genos-huddle-settings", JSON.stringify({ blur: true }));
        expect(huddlePrefs().background).toBe("blur");
        saveHuddlePrefs({ background: "none" });
        expect(huddlePrefs().background).toBe("none");
    });
});
