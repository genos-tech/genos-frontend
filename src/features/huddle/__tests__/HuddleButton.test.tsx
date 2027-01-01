import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NoteModalHostZIndexProvider } from "../../../components/modals/noteModalHostZIndex";
import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { getMyProfile } from "../../admin/services/getMyProfile";
import { setArchivedChannelIds } from "../../archive/archiveState";
import { resetCallState, setCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { fetchLiveHuddles } from "../huddleApi";
import { HuddleButton } from "../HuddleButton";
import { HuddleListMarker } from "../HuddleListMarker";
import { refreshLiveHuddles, resetLiveHuddles, setHuddleSession } from "../liveHuddles";
import type { Call, LiveHuddle } from "../types";

const listed = (huddles: LiveHuddle[]) => ({
    huddles,
    missed: [],
    dismissed: [],
    quiet: [],
    rings: [],
    canStart: true,
});

vi.mock("../huddleApi", () => ({ fetchLiveHuddles: vi.fn() }));
vi.mock("../huddle", () => ({ joinHuddle: vi.fn() }));
vi.mock("../../admin/services/getMyProfile", () => ({ getMyProfile: vi.fn() }));

const live = (count: number, maxParticipants = 25): LiveHuddle => ({
    huddleId: "h1",
    channelId: "c1",
    maxParticipants,
    participants: Array.from({ length: count }, (_, i) => ({ id: `p${i}`, userId: `u${i}` })),
});

const server = async (huddles: LiveHuddle[] | "off", isDemo = false) => {
    vi.mocked(fetchLiveHuddles).mockResolvedValue(huddles === "off" ? "off" : listed(huddles));
    vi.mocked(getMyProfile).mockResolvedValue({ isDemo } as never);
    setHuddleSession({ accessToken: "t", userId: "me" });
    await refreshLiveHuddles();
};

const show = (props: Partial<Parameters<typeof HuddleButton>[0]> = {}, inPreview = false) =>
    render(
        <CssVarsProvider>
            <AvatarContextProvider
                value={{ myself: { userId: "me" }, teamMemberProfiles: {} } as never}
            >
                <NoteModalHostZIndexProvider value={inPreview ? 1400 : undefined}>
                    <HuddleButton
                        chat={{ chatId: "c1" }}
                        chatName="general"
                        isSelfChat={false}
                        {...props}
                    />
                    <div data-testid="row">
                        <HuddleListMarker channelId="c1" />
                    </div>
                </NoteModalHostZIndexProvider>
            </AvatarContextProvider>
        </CssVarsProvider>
    );
const buttons = () => screen.queryAllByRole("button").map((b) => b.getAttribute("aria-label"));
const marker = () => screen.getByTestId("row").textContent;

beforeEach(() => {
    resetLiveHuddles();
    resetCallState();
    setArchivedChannelIds([]);
    vi.mocked(joinHuddle).mockReset();
});
afterEach(cleanup);

describe("no headset", () => {
    it.each([
        ["huddles are off on the server", "off", false],
        ["a demo visitor", [live(2)], true],
    ] as const)("%s: no button, no Join, no marker", async (_name, huddles, isDemo) => {
        await server(huddles === "off" ? "off" : [...huddles], isDemo);
        show();
        expect(buttons()).toEqual([]);
        expect(marker()).toBe("");
    });

    it("before the server answered", () => {
        show();
        expect(buttons()).toEqual([]);
    });

    it.each([
        ["the chat with myself", { isSelfChat: true }, false],
        ["a preview", {}, true],
    ] as const)("%s", async (_name, props, inPreview) => {
        await server([]);
        show(props, inPreview);
        expect(buttons()).toEqual([]);
    });

    it("an archived chat", async () => {
        await server([]);
        setArchivedChannelIds(["c1"]);
        show();
        expect(buttons()).toEqual([]);
    });
});

describe("the headset", () => {
    it("nobody in a huddle: starts one", async () => {
        await server([]);
        show();
        expect(buttons()).toEqual(["Start huddle"]);
        expect(marker()).toBe("");
        fireEvent.click(screen.getByRole("button"));
        expect(joinHuddle).toHaveBeenCalledWith("c1", "general");
    });

    it("people in it: Join, and the list shows how many", async () => {
        await server([live(2)]);
        show();
        expect(buttons()).toEqual(["Join huddle, 2 people in it"]);
        expect(marker()).toBe("2");
        expect(screen.getByRole("img", { name: "Huddle, 2 people in it" })).toBeTruthy();
    });

    it("full: says so in place of Join", async () => {
        await server([live(3, 3)]);
        show();
        expect(buttons()).toEqual([]);
        expect(screen.getByRole("status").textContent).toBe("This huddle is full (3 people)");
    });

    it("full, but one of them is me on another device: Join", async () => {
        const huddle = live(3, 3);
        huddle.participants[2].userId = "me";
        await server([huddle]);
        show();
        expect(buttons()).toEqual(["Join huddle, 3 people in it"]);
    });

    it("mine: opens it; taken over by another device: Join again", async () => {
        await server([live(2)]);
        setCallState({ call: { channelId: "c1", phase: "connected" } as Call });
        const { unmount } = show();
        expect(buttons()).toEqual(["Open call window"]);
        unmount();
        setCallState({ call: { channelId: "c1", phase: "moved" } as Call });
        show();
        expect(buttons()).toEqual(["Join huddle, 2 people in it"]);
    });
});

describe("when the window closes without a call", () => {
    it.each([
        ["starting", [], "Start huddle"],
        ["joining", [live(2)], "Join huddle, 2 people in it"],
    ] as const)("%s: focus is back on the button", async (_name, huddles, label) => {
        await server([...huddles]);
        show();
        act(() => setCallState({ preview: { channelId: "c1", chatName: "general" } }));
        act(() => setCallState({ preview: null }));
        expect(document.activeElement).toBe(screen.getByRole("button", { name: label }));
    });
});
