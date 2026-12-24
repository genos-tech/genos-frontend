import { useState } from "react";
import { Button, Drawer } from "@mui/joy";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { leave, toggleDevice } from "../callController";
import { patchCall, resetCallState, setCallState } from "../callStore";
import { HuddleCall } from "../HuddleCall";

vi.mock("../callController", () => ({
    ALONE_ENDS_MS: 600_000,
    leave: vi.fn(),
    rejoin: vi.fn(),
    startSound: vi.fn(),
    stayAlone: vi.fn(),
    toggleDevice: vi.fn().mockResolvedValue(null),
}));

const person = (id: string) => ({
    id,
    userId: id,
    isMe: id === "me",
    speaking: false,
    micOn: true,
    camera: null,
    screen: null,
});
const joinCall = () =>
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

type Dialogs = {
    settings?: boolean;
    question?: boolean;
    bare?: boolean;
    drawer?: boolean;
    spotlight?: boolean;
};
let setDialogs: (next: Dialogs) => void;
const closed = vi.fn();

const Page = ({ first }: { first: Dialogs }) => {
    const [dialogs, set] = useState(first);
    setDialogs = set;
    const close = (name: keyof Dialogs) => () => {
        closed(name);
        set((now) => ({ ...now, [name]: false }));
    };
    return (
        <>
            <button type="button">behind the dialog</button>
            <HuddleCall />
            <ModalFrame
                actions={<Button>Save</Button>}
                open={Boolean(dialogs.settings)}
                title="Settings"
                onClose={close("settings")}
            >
                <input aria-label="Name" />
            </ModalFrame>
            <ModalFrame
                actions={<Button>Yes</Button>}
                open={Boolean(dialogs.question)}
                title="Sure?"
                zIndex={10020}
                onClose={close("question")}
            />
            <ModalFrame
                closable={false}
                open={Boolean(dialogs.bare)}
                title="Working"
                onClose={close("bare")}
            />
            {/* The layer of the highest dialogs of the app (Spotlight, its settings, events). */}
            <ModalFrame
                open={Boolean(dialogs.spotlight)}
                title="Spotlight"
                zIndex={13250}
                onClose={close("spotlight")}
            />
            <Drawer open={Boolean(dialogs.drawer)} onClose={close("drawer")}>
                <Button>In the drawer</Button>
            </Drawer>
        </>
    );
};

const show = (first: Dialogs = {}) =>
    render(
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
                    <Page first={first} />
                </AvatarContextProvider>
            </MemoryRouter>
        </CssVarsProvider>
    );

/** The observer that keeps the line readable answers one microtask later. */
const settle = () => act(async () => {});
const button = (name: string) => screen.getByRole("button", { name });
const focused = () => {
    const element = document.activeElement as HTMLElement;
    return (
        element.getAttribute("aria-label") ??
        (element.getAttribute("role") === "dialog" ? "the dialog" : element.textContent)
    );
};
const line = () => screen.getByTestId("huddle-bar");
const inLine = () => line().contains(document.activeElement);
/** Presses Tab until the focus has the wanted name, noting every stop on the way. */
const tabTo = async (
    user: ReturnType<typeof userEvent.setup>,
    name: string,
    { shift = false } = {}
) => {
    const stops: string[] = [];
    for (let i = 0; i < 20; i++) {
        await user.tab({ shift });
        stops.push(focused() ?? "");
        if (focused() === name) return stops;
    }
    throw new Error(`Tab did not reach ${name}: ${stops.join(", ")}`);
};

beforeEach(() => {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.mocked(toggleDevice).mockResolvedValue(null);
    vi.mocked(toggleDevice).mockClear();
    vi.mocked(leave).mockClear();
    closed.mockClear();
    joinCall();
});
afterEach(() => {
    cleanup();
    resetCallState();
    vi.unstubAllGlobals();
});

describe("the call line while a dialog is open", () => {
    it("is still there for a screen reader, the page behind is not", async () => {
        show({ settings: true });
        await settle();
        expect(screen.getByRole("region", { name: "Huddle in general" })).toBeTruthy();
        expect(button("Mute")).toBeTruthy();
        expect(button("Leave")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "behind the dialog" })).toBeNull();
    });

    it("is there too when the dialog was open before the call, and after a second dialog", async () => {
        resetCallState();
        show({ settings: true });
        act(() => joinCall());
        await settle();
        expect(button("Leave")).toBeTruthy();
        act(() => setDialogs({ settings: true, question: true }));
        await settle();
        expect(button("Leave")).toBeTruthy();
    });

    it("belongs to the dialog on top, so a screen reader does not leave it out", async () => {
        show({ settings: true });
        await settle();
        const host = line().parentElement!;
        const owned = (name: string) =>
            screen.queryByRole("dialog", { name, hidden: true })?.getAttribute("aria-owns") ??
            null;
        expect(owned("Settings")).toBe(host.id);
        act(() => setDialogs({ settings: true, question: true }));
        await settle();
        expect(owned("Sure?")).toBe(host.id);
        expect(owned("Settings")).toBeNull();
        act(() => setDialogs({ settings: true }));
        await settle();
        expect(owned("Settings")).toBe(host.id);
    });

    it("Tab goes from the dialog to mute and leave and back, never to the page", async () => {
        const user = userEvent.setup();
        show({ settings: true });
        await settle();
        const stops = await tabTo(user, "Mute");
        stops.push(...(await tabTo(user, "Leave")));
        await user.tab();
        expect(focused()).toBe("Close");
        stops.push(...(await tabTo(user, "Leave")));
        expect(stops).toContain("Name");
        expect(stops).toContain("Save");
        expect(stops).not.toContain("behind the dialog");
    });

    it("Shift+Tab goes the same ring backwards", async () => {
        const user = userEvent.setup();
        show({ settings: true });
        await settle();
        const stops = await tabTo(user, "Leave", { shift: true });
        stops.push(...(await tabTo(user, "Mute", { shift: true })));
        stops.push(...(await tabTo(user, "Save", { shift: true })));
        stops.push(...(await tabTo(user, "Mute", { shift: true })));
        expect(stops).toContain("Name");
        expect(stops).not.toContain("behind the dialog");
    });

    it("mutes and leaves from the keyboard, with the dialog left open", async () => {
        const user = userEvent.setup();
        show({ settings: true });
        await settle();
        await tabTo(user, "Mute");
        await user.keyboard("{Enter}");
        expect(toggleDevice).toHaveBeenCalledWith("microphone");
        expect(inLine()).toBe(true);
        await tabTo(user, "Leave");
        await user.keyboard("{Enter}");
        expect(leave).toHaveBeenCalled();
        expect(screen.getByRole("dialog", { name: "Settings" })).toBeTruthy();
    });

    it("Escape on the line closes the dialog on top only", async () => {
        const user = userEvent.setup();
        show({ settings: true });
        act(() => setDialogs({ settings: true, question: true }));
        await settle();
        await tabTo(user, "Mute");
        await user.keyboard("{Escape}");
        await settle();
        expect(closed.mock.calls).toEqual([["question"]]);
        expect(screen.getByRole("dialog", { name: "Settings" })).toBeTruthy();
    });

    it("works with a dialog that has nothing to focus, and with a drawer", async () => {
        const user = userEvent.setup();
        show({ bare: true });
        await settle();
        await tabTo(user, "Mute");
        await tabTo(user, "Leave");
        await user.tab();
        expect(inLine()).toBe(true);
        act(() => setDialogs({ drawer: true }));
        await settle();
        await tabTo(user, "In the drawer");
        const stops = await tabTo(user, "Leave");
        expect(stops).not.toContain("behind the dialog");
    });

    it("leaves a dialog's own focus rule alone: focus sent to the page comes back", async () => {
        show({ settings: true });
        await settle();
        const behind = screen.getByText("behind the dialog");
        act(() => behind.focus());
        expect(document.activeElement).not.toBe(behind);
        expect(
            screen.getByRole("dialog", { name: "Settings" }).contains(document.activeElement)
        ).toBe(true);
    });

    it("keeps the focus on a control that was clicked", async () => {
        show({ settings: true });
        await settle();
        act(() => button("Mute").focus());
        fireEvent.click(button("Mute"));
        expect(focused()).toBe("Mute");
    });
});

describe("the steps to allow a microphone", () => {
    const layer = (element: Element) => Number(getComputedStyle(element).zIndex);
    const dialogRoot = (name: string) =>
        screen.getByRole("dialog", { name, hidden: true }).closest(".MuiModal-root")!;
    const openSteps = async () => {
        patchCall({ problem: { device: "microphone", trouble: "blocked" } });
        await settle();
        act(() => button("How to allow").focus());
        fireEvent.click(button("How to allow"));
        await settle();
        return dialogRoot("Allow the microphone and camera");
    };

    it("open under the line, which stays usable as with any dialog", async () => {
        show();
        const steps = await openSteps();
        expect(layer(steps)).toBeLessThan(layer(line()));
        expect(button("Leave")).toBeTruthy();
    });

    it("open over a dialog raised high, so the button on the line shows them", async () => {
        show({ spotlight: true });
        const steps = await openSteps();
        expect(layer(steps)).toBeGreaterThan(layer(dialogRoot("Spotlight")));
        expect(layer(steps)).toBeLessThan(layer(line()));
    });

    it("open over the full view", async () => {
        show();
        act(() => patchCall({ fullView: true }));
        const steps = await openSteps();
        expect(layer(steps)).toBeGreaterThan(layer(screen.getByTestId("huddle-full-view")));
    });

    it("Tab reaches the line and comes back, and Escape there closes the steps", async () => {
        const user = userEvent.setup();
        show();
        await openSteps();
        await tabTo(user, "Mute");
        await tabTo(user, "Leave");
        await tabTo(user, "Done, try again");
        await tabTo(user, "Mute");
        await user.keyboard("{Escape}");
        await settle();
        expect(
            screen.queryByRole("dialog", { name: "Allow the microphone and camera", hidden: true })
        ).toBeNull();
    });
});

describe("the call line with no dialog", () => {
    it("is an ordinary part of the page", async () => {
        const user = userEvent.setup();
        show();
        await settle();
        act(() => button("Mute").focus());
        await user.tab({ shift: true });
        expect(focused()).toBe("behind the dialog");
    });
});
