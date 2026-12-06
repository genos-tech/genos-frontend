import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
import { channelService } from "../services/channel/channelService";
import { subscribeRequestErrors } from "../services/requestErrorNotifier";
import type { UserProps } from "../types/admin";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "test-token" }),
    useOptionalAccessToken: () => "test-token",
}));
vi.mock("../features/admin/services/loadTeamMemberInfo", () => ({
    loadTeamMemberInfo: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../db/repositories/user", () => ({
    UserRepository: vi.fn(() => ({ saveUser: vi.fn().mockResolvedValue(true) })),
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        getSnapshot: vi.fn(() => ({ channels: new Map(), membersByChannel: new Map() })),
        createChannel: vi.fn(),
    },
}));

const makeUser = (over: Partial<UserProps> = {}): UserProps => ({
    teamId: "team-1",
    teamName: "Team One",
    userId: "user-1",
    userName: "Alice",
    userEmail: "alice@example.com",
    tsLastSeen: "",
    tsJoined: "",
    customStatus: "",
    avatarImgPath: "",
    isOfflineForced: "false",
    role: "",
    ...over,
});

const renderProfile = () => {
    const useCM = {
        setCurrentMainChat: vi.fn(),
        setIsMainChatVisible: vi.fn(),
    };
    const setOpenUserProfile = vi.fn();
    render(
        <MemoryRouter>
            <CssVarsProvider>
                <UserProfile
                    isYou={false}
                    myself={makeUser({ userId: "me", userName: "Me" })}
                    setMyself={vi.fn()}
                    setOpenUserProfile={setOpenUserProfile}
                    socket={null}
                    useCM={useCM as never}
                    user={makeUser()}
                    useUISM={{} as never}
                    openUserProfile
                />
            </CssVarsProvider>
        </MemoryRouter>
    );
    return { useCM, setOpenUserProfile };
};

describe("user profile: opening the first DM fails (MIP-2925)", () => {
    const toasts: Array<[string, string | undefined]> = [];
    beforeEach(() => {
        toasts.length = 0;
        vi.mocked(channelService.createChannel).mockReset();
        subscribeRequestErrors((kind, text) => toasts.push([kind, text]));
    });

    it("shows the approved message once and keeps the profile open", async () => {
        vi.mocked(channelService.createChannel).mockRejectedValueOnce(new Error("offline"));
        vi.spyOn(console, "error").mockImplementation(() => {});
        const { setOpenUserProfile } = renderProfile();
        await userEvent.click(screen.getByRole("button", { name: /dm to alice/i }));
        await waitFor(() => expect(toasts).toHaveLength(1));
        expect(toasts[0]).toEqual([
            "serverMessage",
            "Couldn't open the direct message. Please try again.",
        ]);
        expect(setOpenUserProfile).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(screen.getByRole("button", { name: /dm to alice/i })).not.toBeDisabled()
        );
    });

    it("shows nothing when the DM opens", async () => {
        vi.mocked(channelService.createChannel).mockResolvedValueOnce({
            id: "c1",
            isPrivate: true,
        } as never);
        const { setOpenUserProfile } = renderProfile();
        await userEvent.click(screen.getByRole("button", { name: /dm to alice/i }));
        await waitFor(() => expect(setOpenUserProfile).toHaveBeenCalledWith(false));
        expect(toasts).toHaveLength(0);
    });
});
