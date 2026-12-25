/**
 * MIP-3874: "Archive group" in a group's profile asks before it archives, as a project does.
 * Restoring acts at once.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { markChannelArchived } from "../features/archive/archiveState";
import { ModalGMProfile } from "../features/chat/components/modals/ModalGMProfile";
import { getMessages, loadLocale, type Locale } from "../i18n";
import { enFull as en } from "../i18n/locales/en/full";
import type { UserProps } from "../types/admin";
import type { AllChatProps } from "../types/chat";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "token" }),
    useOptionalAccessToken: () => "token",
}));

const CHANNEL_ID = "11111111-1111-4111-8111-111111111111";
const snapshot = {
    channels: new Map([
        [
            CHANNEL_ID,
            {
                id: CHANNEL_ID,
                title: "Launch crew",
                ownerId: "u-owner",
                legacyChatId: 42,
                isPrivate: false,
                isExternal: false,
                profileImageUrl: "",
                tsCreated: "2026-01-02T03:04:05Z",
            },
        ],
    ]),
    membersByChannel: new Map([
        [
            CHANNEL_ID,
            [
                {
                    userId: "u-owner",
                    memberRole: "owner",
                    tsJoined: "2026-01-02T03:04:05Z",
                    user: { userName: "Ada", userEmail: "ada@example.com", avatarImgPath: "" },
                },
                {
                    userId: "u-me",
                    memberRole: "member",
                    tsJoined: "2026-01-02T03:04:05Z",
                    user: { userName: "Bo", userEmail: "bo@example.com", avatarImgPath: "" },
                },
            ],
        ],
    ]),
};

const archiveChannel = vi.fn(() => Promise.resolve());
const unarchiveChannel = vi.fn(() => Promise.resolve());
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        getSnapshot: () => snapshot,
        subscribe: () => () => {},
        refreshChannelMembers: () => Promise.resolve(),
        archiveChannel: (...a: unknown[]) => archiveChannel(...(a as [])),
        unarchiveChannel: (...a: unknown[]) => unarchiveChannel(...(a as [])),
    },
}));

vi.mock("../components/ui/avatars/AvatarContext", () => ({
    useUserProfile: () => ({ userName: "Ada", userEmail: "ada@example.com" }),
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({
    AvatarWithStatus: () => <div />,
}));
vi.mock("../components/ui/memberRoles/MemberRoleControl", () => ({
    MemberRoleControl: () => <div />,
}));
vi.mock("../features/chat/components/modals/ExternalSharesPanel", () => ({
    ExternalSharesPanel: () => <div />,
}));
vi.mock("../features/chat/components/modals/ModalAddMembers", () => ({
    ModalAddMembers: () => null,
}));
vi.mock("../features/chat/utils/channelIdResolvers", () => ({
    resolveLegacyChatId: () => 42,
}));

const copy = en.common.archive;
const gmChat = { chatId: CHANNEL_ID, chatType: 2, chatName: "Launch crew" } as AllChatProps;

const renderModal = (userId: string, setOpen = vi.fn()) =>
    render(
        <CssVarsProvider>
            <ModalGMProfile
                gmChat={gmChat}
                myself={{ userId, teamId: "t-1", teamName: "Team" } as UserProps}
                openModalGMProfile={true}
                setAvatarUserId={vi.fn()}
                setMyself={vi.fn()}
                setOpenModalGMProfile={setOpen}
                setOpenUserProfile={vi.fn()}
                socket={null}
                useCM={{ allChats: [], funcSetAllChats: vi.fn(), setAllChats: vi.fn() } as never}
                useTEM={{ teamMemberProfiles: {} } as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    );

const LOCALES: Locale[] = ["en", "ja", "zh", "es", "fr", "hi", "ar"];

beforeAll(async () => {
    await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

beforeEach(() => {
    archiveChannel.mockClear();
    unarchiveChannel.mockClear();
});

afterEach(() => {
    cleanup();
    markChannelArchived(CHANNEL_ID, false);
});

const archiveButton = () => screen.findByRole("button", { name: copy.archiveMenuChat });
const question = () => screen.queryByRole("dialog", { name: copy.archiveGroupTitle });

describe("archiving a group from its profile", () => {
    it("asks first, naming the group, with focus on Cancel", async () => {
        renderModal("u-owner");
        fireEvent.click(await archiveButton());

        const dialog = question()!;
        expect(within(dialog).getByText("Launch crew")).toBeTruthy();
        expect(within(dialog).getByText(copy.archiveInsteadHint)).toBeTruthy();
        expect(document.activeElement).toBe(
            within(dialog).getByRole("button", { name: en.common.actions.cancel })
        );
        expect(archiveChannel).not.toHaveBeenCalled();
    });

    it("archives once confirmed", async () => {
        renderModal("u-owner");
        fireEvent.click(await archiveButton());
        fireEvent.click(within(question()!).getByRole("button", { name: copy.archiveAction }));

        await waitFor(() => expect(archiveChannel).toHaveBeenCalledWith(CHANNEL_ID));
        await waitFor(() => expect(question()).toBeNull());
        expect(archiveChannel).toHaveBeenCalledTimes(1);
    });

    it("changes nothing on Cancel", async () => {
        renderModal("u-owner");
        fireEvent.click(await archiveButton());
        fireEvent.click(
            within(question()!).getByRole("button", { name: en.common.actions.cancel })
        );

        await waitFor(() => expect(question()).toBeNull());
        expect(archiveChannel).not.toHaveBeenCalled();
    });

    it("restores at once", async () => {
        markChannelArchived(CHANNEL_ID, true);
        renderModal("u-owner");
        fireEvent.click(await screen.findByRole("button", { name: copy.unarchiveMenuChat }));

        await waitFor(() => expect(unarchiveChannel).toHaveBeenCalledWith(CHANNEL_ID));
        expect(question()).toBeNull();
    });

    it.each(LOCALES)("asks in %s's own words", (locale) => {
        const title = getMessages(locale).common.archive.archiveGroupTitle;
        expect(title).toBeTruthy();
        if (locale !== "en") expect(title).not.toBe(copy.archiveGroupTitle);
    });
});
