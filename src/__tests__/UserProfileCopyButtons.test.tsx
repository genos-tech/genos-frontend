import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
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

describe("user profile: copy buttons for ids and email", () => {
    it("copies the user id, the team id and the email, each with its own named button", async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        renderProfile();
        for (const [name, value] of [
            ["Copy User ID", "user-1"],
            ["Copy Team ID", "team-1"],
            ["Copy Email address", "alice@example.com"],
        ]) {
            await user.click(screen.getByRole("button", { name }));
            expect(writeText).toHaveBeenLastCalledWith(value);
        }
        expect((await screen.findAllByText("Copied!")).length).toBeGreaterThan(0);
    });

    // MIP-3732: below `sm` the two were stacked, so the button sat alone under the address.
    // jsdom has no layout; what it can say is that their row has no narrow-screen column.
    it("keeps the email's copy button in one row with the address", () => {
        renderProfile();
        const button = screen.getByRole("button", { name: "Copy Email address" });
        const link = screen.getByRole("link", { name: /alice@example\.com/ });
        const row = link.parentElement!;
        expect(row.contains(button)).toBe(true);
        expect(getComputedStyle(row).flexDirection).toBe("row");
    });
});
