import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { toast } from "../../../components/ui/feedback/toastStore";
import { loadLocale } from "../../../i18n/localeLoaders";
import { withHuddle } from "../../../i18n/sections/huddle";
import { leave, toggleDevice } from "../callController";
import { patchCall, resetCallState, setCallState } from "../callStore";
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
            joinedAt: Date.now(),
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
const button = (name: string) => screen.queryByRole("button", { name });
const inMini = () => within(opened.document.body);
const open = async () => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Open mini window" }));
    });
};

beforeEach(() => {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.mocked(leave).mockClear();
    vi.mocked(toggleDevice).mockClear();
    requestWindow.mockReset();
});
afterEach(() => {
    cleanup();
    resetCallState();
    vi.unstubAllGlobals();
    delete window.genosDesktop;
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
});

describe("where the browser has no such window", () => {
    it("offers no button", () => {
        show();
        expect(button("Mute")).toBeTruthy();
        expect(button("Open mini window")).toBeNull();
    });

    it("nor in the desktop app", () => {
        offerMiniWindows();
        window.genosDesktop = {} as never;
        show();
        expect(button("Open mini window")).toBeNull();
    });
});

describe("the mini window", () => {
    beforeEach(offerMiniWindows);

    it("opens with the chat, the faces, mute, camera and leave", async () => {
        show();
        await open();
        expect(requestWindow).toHaveBeenCalledTimes(1);
        const mini = inMini();
        expect(mini.getByRole("main", { name: "Huddle in general" }).textContent).toContain(
            "general"
        );
        const faces = mini.getAllByRole("listitem").map((face) => face.getAttribute("aria-label"));
        expect(faces).toEqual(["Ann", "You"]);
        for (const name of ["Mute", "Turn camera on", "Leave"]) {
            expect(mini.getByRole("button", { name })).toBeTruthy();
        }
        expect(mini.queryByRole("button", { name: "Share screen" })).toBeNull();
        expect(opened.document.title).toBe("general");
    });

    it("mutes, turns the camera on and leaves from there", async () => {
        show();
        await open();
        await act(async () => {
            fireEvent.click(inMini().getByRole("button", { name: "Mute" }));
            fireEvent.click(inMini().getByRole("button", { name: "Turn camera on" }));
        });
        expect(toggleDevice).toHaveBeenCalledWith("microphone");
        expect(toggleDevice).toHaveBeenCalledWith("camera");
        fireEvent.click(inMini().getByRole("button", { name: "Leave" }));
        expect(leave).toHaveBeenCalled();
    });

    it("closing it keeps the call, and it can be opened again", async () => {
        show();
        await open();
        act(() => opened.close());
        expect(leave).not.toHaveBeenCalled();
        expect(button("Mute")).toBeTruthy();
        await open();
        expect(requestWindow).toHaveBeenCalledTimes(2);
    });

    it("the button on the line closes it too", async () => {
        show();
        await open();
        fireEvent.click(screen.getByRole("button", { name: "Close mini window" }));
        expect(opened.close).toHaveBeenCalled();
        expect(button("Open mini window")).toBeTruthy();
    });

    it("is named after the chat of the call that runs", async () => {
        show();
        await open();
        act(() => patchCall({ channelId: "c2", chatName: "design" }));
        expect(opened.document.title).toBe("design");
    });

    it("closes when the call ends", async () => {
        show();
        await open();
        act(() => resetCallState());
        expect(opened.close).toHaveBeenCalled();
    });

    it("closes when the call moves to another device", async () => {
        show();
        await open();
        act(() => patchCall({ phase: "moved", people: [] }));
        expect(opened.close).toHaveBeenCalled();
    });

    it("closes at once when the call ended while the browser opened it", async () => {
        let give: (win: Window) => void = () => {};
        requestWindow.mockImplementation(() => new Promise<Window>((resolve) => (give = resolve)));
        show();
        await open();
        act(() => resetCallState());
        const late = fakeWindow();
        await act(async () => give(late));
        expect(late.close).toHaveBeenCalled();
    });

    it("says so when the browser does not open it", async () => {
        const error = vi.spyOn(toast, "error");
        requestWindow.mockRejectedValue(new Error("NotAllowedError"));
        show();
        await open();
        expect(error).toHaveBeenCalledWith("The mini window did not open.", { id: "huddle" });
        expect(button("Open mini window")).toBeTruthy();
    });

    it("says a trouble with a device, and a lost connection", async () => {
        show();
        await open();
        const said = () => inMini().getByRole("status").textContent;
        expect(said()).toBe("");
        act(() => patchCall({ problem: { device: "camera", trouble: "busy" } }));
        expect(said()).toBe("Another app is using your camera");
        act(() => patchCall({ problem: null, phase: "lost", brokenAt: Date.now() }));
        expect(said()).toBe("Connection lost. Reconnecting…");
    });

    it("shows six faces, somebody who speaks among them, and counts the rest", async () => {
        const many = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) =>
            person(id, { speaking: id === "h" })
        );
        show({ people: many });
        await open();
        const faces = inMini().getAllByRole("listitem");
        expect(faces).toHaveLength(6);
        expect(faces[5].getAttribute("aria-label")).toBe("Someone is speaking");
        expect(inMini().getByText("+2")).toBeTruthy();
    });

    it("takes the page's styles and follows its theme and direction", async () => {
        const style = document.head.appendChild(document.createElement("style"));
        style.textContent = ":root { --probe: 1px; }";
        document.documentElement.setAttribute("data-theme", "purple");
        show();
        await open();
        const root = opened.document.documentElement;
        expect(opened.document.head.textContent).toContain("--probe");
        expect(root.getAttribute("data-theme")).toBe("purple");
        await act(async () => {
            document.documentElement.setAttribute("data-joy-color-scheme", "dark");
            document.documentElement.setAttribute("dir", "rtl");
        });
        expect(root.getAttribute("data-joy-color-scheme")).toBe("dark");
        expect(root.getAttribute("dir")).toBe("rtl");
        style.remove();
        for (const name of ["data-theme", "data-joy-color-scheme", "dir"]) {
            document.documentElement.removeAttribute(name);
        }
    });
});

describe("its words", () => {
    it("are in all seven languages", async () => {
        const english = new Set<string>();
        const locales = ["en", "ja", "zh", "es", "fr", "hi", "ar"] as const;
        for (const locale of locales) {
            const words = withHuddle(await loadLocale(locale)).huddle;
            const said = [
                words.controls.openMini,
                words.controls.closeMini,
                words.messages.miniFailed,
            ];
            for (const text of said) expect(text, locale).toBeTruthy();
            english.add(said.join("|"));
        }
        expect(english.size).toBe(locales.length);
    });
});
