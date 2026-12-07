/**
 * MIP-2940: a member who came in through a synced mention-group link is not labelled with the raw kind.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ModalTeamFolderMembers } from "../features/notes/team-notes/modals/ModalTeamFolderMembers";
import type { UserProps } from "../types/admin";
import type { TeamNoteFolderTreeNode } from "../types/notes";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: [] }),
}));
vi.mock("../features/admin/components/team/ObjectSharesSection", () => ({
    ObjectSharesSection: () => null,
}));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));

const load = vi.hoisted(() => vi.fn<(m: unknown, folderId: number) => Promise<unknown>>());
vi.mock("../features/notes/team-notes/services/teamNoteFolderMembers", () => ({
    loadTeamFolderMembers: load,
    grantTeamFolderMembers: vi.fn(),
    revokeTeamFolderMember: vi.fn(),
}));

const folder = {
    folderId: 1,
    name: "Folder",
    tags: [],
    myRoleId: 2,
} as unknown as TeamNoteFolderTreeNode;

describe("team folder members, synced group link", () => {
    it("does not print the raw kind for a member brought in by a link", async () => {
        load.mockResolvedValue([
            {
                userId: "u2",
                userName: "Bob",
                roleId: 3,
                viaGroupType: "group_link",
                viaGroupId: "7",
            },
        ]);
        render(
            <CssVarsProvider>
                <ModalTeamFolderMembers
                    folder={folder}
                    myself={{ userId: "u1", teamId: "t1" } as UserProps}
                    socket={null}
                    useCM={{ allChats: [] } as never}
                    useTEM={{ currentTeam: { isGuest: false }, teamMembers: [] } as never}
                    open
                    onChanged={() => {}}
                    onClose={() => {}}
                />
            </CssVarsProvider>
        );
        await act(async () => void (await Promise.resolve()));
        expect(screen.getByText("Bob")).toBeTruthy();
        expect(screen.queryByText(/group_link/)).toBeNull();
    });
});
