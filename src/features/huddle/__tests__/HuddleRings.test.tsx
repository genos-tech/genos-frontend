/** MIP-3895: the ringing and missed cards, their buttons, their sound and the computer's notice. */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { NotificationsContext } from "../../../services/notifications/notificationsContextState";
import { isWindowInUse } from "../../../services/notifications/windowInUse";
import { resetCallState } from "../callStore";
import { joinHuddle } from "../huddle";
import { requestDismiss } from "../huddleApi";
import { HuddleRings } from "../HuddleRings";
import { noteQuiet, offerHuddle, resetRings, RING_MS } from "../ringing";
import { startRinging } from "../ringSound";

vi.mock("../huddle", () => ({ joinHuddle: vi.fn() }));
vi.mock("../huddleApi", () => ({ requestDismiss: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../ringSound", () => ({ startRinging: vi.fn(() => vi.fn()) }));
vi.mock("../../../services/notifications/windowInUse", () => ({
    isWindowInUse: vi.fn(() => true),
}));

const manager = {
    notify: vi.fn(),
    isMuted: vi.fn(() => false),
    getIsSnoozedNow: vi.fn(() => false),
    isCategoryEnabled: vi.fn(() => true),
};

const ring = (channelKind = 1) =>
    act(() =>
        offerHuddle(
            {
                huddleId: "h1",
                channelId: "c1",
                channelKind,
                participants: [{ id: "p-ann", userId: "ann" }],
            },
            "me",
            0,
            true
        )
    );
const show = () =>
    render(
        <CssVarsProvider>
            <NotificationsContext.Provider value={{ manager } as never}>
                <AvatarContextProvider
                    value={
                        {
                            myself: { userId: "me", userName: "Sam" },
                            teamMemberProfiles: { ann: { userId: "ann", userName: "Ann" } },
                        } as never
                    }
                >
                    <HuddleRings accessToken="token" />
                </AvatarContextProvider>
            </NotificationsContext.Provider>
        </CssVarsProvider>
    );
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
    vi.useFakeTimers();
    resetRings();
    resetCallState();
    vi.clearAllMocks();
    vi.mocked(isWindowInUse).mockReturnValue(true);
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("a quiet call from somebody who called again and again", () => {
    it("shows with Join, with no sound and no notification", () => {
        vi.mocked(isWindowInUse).mockReturnValue(false);
        show();
        act(() => noteQuiet(["h1"]));
        ring();
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.getByRole("status").textContent).toBe("Annis calling you");
        expect(startRinging).not.toHaveBeenCalled();
        expect(manager.notify).not.toHaveBeenCalled();
        click("Join");
        expect(joinHuddle).toHaveBeenCalledWith("c1", "Ann");
    });
});

describe("a ringing direct message", () => {
    it("says who calls, rings, and Join goes into the call", () => {
        show();
        ring();
        expect(screen.getByRole("alert").textContent).toBe("Annis calling you");
        expect(startRinging).toHaveBeenCalledWith(RING_MS);
        // Genos is what the person looks at: the card is enough.
        expect(manager.notify).not.toHaveBeenCalled();
        click("Join");
        expect(joinHuddle).toHaveBeenCalledWith("c1", "Ann");
        expect(screen.queryByTestId("huddle-ring-ringing")).toBeNull();
        expect(requestDismiss).not.toHaveBeenCalled();
    });

    it("Not now closes it and stops the sound", () => {
        const stop = vi.fn();
        vi.mocked(startRinging).mockReturnValue(stop);
        show();
        ring();
        click("Not now");
        expect(screen.queryByTestId("huddle-ring-ringing")).toBeNull();
        expect(stop).toHaveBeenCalled();
        expect(requestDismiss).toHaveBeenCalledWith("token", "h1");
    });

    it("after half a minute stays as a missed notice until closed", () => {
        show();
        ring();
        act(() => vi.advanceTimersByTime(RING_MS));
        expect(screen.getByTestId("huddle-ring-missed").textContent).toContain("Missed huddle");
        expect(screen.queryByRole("button", { name: "Not now" })).toBeNull();
        click("Close");
        expect(screen.queryByTestId("huddle-ring-missed")).toBeNull();
        expect(requestDismiss).toHaveBeenCalledWith("token", "h1");
    });

    it.each([
        ["a muted chat", () => manager.isMuted.mockReturnValueOnce(true)],
        ["paused notifications", () => manager.getIsSnoozedNow.mockReturnValueOnce(true)],
        ["the switch off", () => manager.isCategoryEnabled.mockReturnValueOnce(false)],
    ])("%s shows the card without sound", (_why, quiet) => {
        quiet();
        show();
        ring();
        expect(screen.getByTestId("huddle-ring-ringing")).toBeTruthy();
        expect(startRinging).not.toHaveBeenCalled();
    });

    it("also asks for the computer's notification when Genos is not in use", () => {
        vi.mocked(isWindowInUse).mockReturnValue(false);
        show();
        ring();
        expect(manager.notify).toHaveBeenCalledTimes(1);
        expect(manager.notify.mock.calls[0][0]).toMatchObject({
            id: "huddle:h1",
            category: "huddle_ring",
            title: "Ann is calling you",
            source: { chatType: 1, chatId: "c1" },
        });
    });
});

describe("a huddle in another chat", () => {
    it("is one quiet notice, with no card and no sound", () => {
        show();
        ring(2);
        expect(manager.notify).toHaveBeenCalledTimes(1);
        expect(manager.notify.mock.calls[0][0]).toMatchObject({
            category: "huddle_start",
            title: "Ann started a huddle",
            source: { chatType: 2, chatId: "c1" },
        });
        expect(screen.queryByTestId("huddle-ring-ringing")).toBeNull();
        expect(startRinging).not.toHaveBeenCalled();
    });
});
