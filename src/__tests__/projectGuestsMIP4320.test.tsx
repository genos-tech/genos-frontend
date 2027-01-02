// MIP-4320: the project panel's member list left out the project's guests, so there was no
// remove button for them either.
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { rememberedPerson, rememberPeople } from "../components/ui/avatars/userDirectory";
import { ModalProjectProfile } from "../features/admin/components/modals/ModalProjectProfile";
import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
import { I18nProvider } from "../i18n";

const row = (userId: string, userName: string, memberRole: string) => ({
    userId,
    userName,
    userEmail: `${userName}@example.com`,
    memberRole,
});
const loadTeamMemberInfo = vi.hoisted(() => vi.fn(() => Promise.resolve(undefined)));
vi.mock("../features/admin/services/loadTeamMemberInfo", () => ({ loadTeamMemberInfo }));
const profile = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock("../services/loadProjectProfile", () => ({
    loadProjectProfile: () => Promise.resolve(profile.current),
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "token" }),
    useOptionalAccessToken: () => null,
}));
vi.mock("../hooks/common/usePlaceGroupLinks", () => ({
    usePlaceGroupLinks: () => ({ byUser: {}, links: [], reload: vi.fn() }),
}));
vi.mock("../features/admin/services/leaveForChat", () => ({ useCloseOnLeaveForChat: vi.fn() }));
vi.mock("../features/chat/utils/channelIdResolvers", () => ({ resolveLegacyChatId: () => 5 }));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({
    AvatarWithStatus: ({ avatarUser }: { avatarUser: { userName: string } }) => (
        <span>{avatarUser.userName}</span>
    ),
}));
vi.mock("../components/ui/avatars/BaseAvatar", () => ({ BaseAvatar: () => null }));
vi.mock("../features/admin/components/team/ObjectSharesSection", () => ({
    ObjectSharesSection: ({ onChanged }: { onChanged: () => void }) => (
        <button type="button" onClick={onChanged}>
            share changed
        </button>
    ),
}));
vi.mock("../features/chat/components/modals/ModalAddMembers", () => ({
    ModalAddMembers: () => null,
}));
vi.mock("../features/admin/components/modals/ModalInviteMembers", () => ({
    ModalInviteMembers: () => null,
}));

const open = (myself: string, guests?: ReturnType<typeof row>[]) => {
    profile.current = {
        projectId: 5,
        projectName: "Client site",
        ownerUserId: "owner",
        projectMembers: [row("owner", "Olive", "viewer"), row("mate", "Marco", "viewer")],
        projectGuests: guests,
        tsCreatedAt: "2026-12-01T00:00:00Z",
        projectLabels: [],
    };
    const props: Record<string, unknown> = {
        socket: null,
        useTEM: { currentTeam: { teamOwnerId: "owner" }, teamMembers: [], teamMemberProfiles: {} },
        myself: { userId: myself, teamId: "team" },
        setMyself: vi.fn(),
        pmChat: { chatId: "c", chatType: 3, chatName: "Client site" },
        openModalProjectProfile: true,
        setOpenModalProjectProfile: vi.fn(),
        setAvatarUserId: vi.fn(),
        setOpenUserProfile: vi.fn(),
        useCM: { allChats: [] },
        useUISM: {},
    };
    const Panel = ModalProjectProfile as unknown as (p: Record<string, unknown>) => null;
    render(
        <CssVarsProvider>
            <I18nProvider>
                <Panel {...props} />
            </I18nProvider>
        </CssVarsProvider>
    );
};

const memberRow = async (name: string) =>
    (await screen.findByText(name, { selector: "span" })).closest(
        ".MuiListItemButton-root"
    ) as HTMLElement;

const showProfile = (user: Record<string, unknown>) => {
    const Card = UserProfile as unknown as (p: Record<string, unknown>) => null;
    render(
        <CssVarsProvider>
            <I18nProvider>
                <MemoryRouter>
                    <Card
                        myself={{ userId: "me", teamId: "team" }}
                        openUserProfile={true}
                        setMyself={vi.fn()}
                        setOpenUserProfile={vi.fn()}
                        useCM={{ allChats: [] }}
                        user={user}
                        useUISM={{}}
                    />
                </MemoryRouter>
            </I18nProvider>
        </CssVarsProvider>
    );
};

describe("a guest's profile card (MIP-4320)", () => {
    it("asks for no member record for a guest, and shows no empty team fields", async () => {
        rememberPeople([row("walkin", "Ines", "guest")]);
        showProfile(rememberedPerson("walkin") as never);
        await screen.findByText("Ines");
        expect(loadTeamMemberInfo).not.toHaveBeenCalled();
        expect(screen.queryByText("Team name")).toBeNull();
        expect(screen.queryByText("Team ID")).toBeNull();
    });

    it("asks none for someone from a connected team either, and does for a teammate", async () => {
        showProfile({ ...row("b", "Bruno", ""), tsJoined: "", teamId: "team", isExternal: true });
        await screen.findByText("Bruno");
        expect(loadTeamMemberInfo).not.toHaveBeenCalled();
        showProfile({
            ...row("m", "Marco", ""),
            tsJoined: "",
            teamId: "team",
            teamName: "Northwind",
        });
        await waitFor(() => expect(loadTeamMemberInfo).toHaveBeenCalledTimes(1));
    });
});

describe("guests in the project panel (MIP-4320)", () => {
    it("lists a guest with the Guest chip, a remove button and no role picker", async () => {
        open("owner", [row("client", "Carla", "guest")]);
        const guest = within(await memberRow("Carla"));
        expect(guest.getByText("Guest")).toBeTruthy();
        expect(guest.queryByRole("combobox")).toBeNull();
        expect(guest.getByTestId("remove-member-client")).toBeTruthy();
        // A member of the team keeps the picker.
        expect(within(await memberRow("Marco")).getByRole("combobox")).toBeTruthy();
        expect(screen.getByText("Members (3/3)")).toBeTruthy();
    });

    it("names an invited guest, whom no team's people list holds", async () => {
        open("owner", [row("invited", "Ines", "guest")]);
        await memberRow("Ines");
        expect(rememberedPerson("invited")?.userEmail).toBe("Ines@example.com");
    });

    it("gives somebody who cannot manage no remove button on the guest", async () => {
        open("mate", [row("client", "Carla", "guest")]);
        const guest = within(await memberRow("Carla"));
        expect(guest.getByText("Guest")).toBeTruthy();
        expect(guest.queryByTestId("remove-member-client")).toBeNull();
    });

    it("reads the list again when a share changes, and keeps it if that read fails", async () => {
        open("owner");
        await memberRow("Marco");
        profile.current = { ...profile.current, projectGuests: [row("new", "Nadia", "guest")] };
        fireEvent.click(screen.getByText("share changed"));
        await memberRow("Nadia");
        profile.current = undefined as never;
        await act(async () => {
            fireEvent.click(screen.getByText("share changed"));
        });
        expect(await memberRow("Nadia")).toBeTruthy();
        expect(await memberRow("Marco")).toBeTruthy();
    });

    it("reads an older server's answer, with no guest list", async () => {
        open("owner");
        await memberRow("Marco");
        await waitFor(() => expect(screen.queryByText("Carla")).toBeNull());
    });
});
