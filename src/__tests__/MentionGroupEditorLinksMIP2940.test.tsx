/**
 * MIP-2940: roles, "Who can change members" (locked with a reason) and "Linked to" in the mention
 * group editor. A group without the link fields is the editor as it always was.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MentionGroupEditor } from "../components/layout/MentionGroupEditor";
import { I18nProvider } from "../i18n";
import * as api from "../services/mentionGroupLinksApi";
import type { MentionGroup } from "../services/mentionGroupsApi";

const state = vi.hoisted(() => ({
    groups: [] as unknown[],
    updateGroup: vi.fn(async () => ({})),
}));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({
        mentionGroups: state.groups,
        updateGroup: state.updateGroup,
        deleteGroup: vi.fn(),
        addMembers: vi.fn(),
        removeMember: vi.fn(),
        refresh: vi.fn(async () => {}),
    }),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../services/mentionGroupLinksApi", () => ({
    listGroupLinks: vi.fn(async () => [
        {
            linkId: 1,
            groupId: 5,
            groupName: "design",
            targetType: "project",
            targetId: "7",
            role: "viewer",
            createdBy: null,
            tsCreatedAt: null,
            placeName: "Design review",
        },
        { linkId: 2, hidden: true },
    ]),
    setMentionGroupRole: vi.fn(async () => ({ ok: true, data: {} })),
    removeGroupLink: vi.fn(async () => ({ ok: true, data: { removed: 0 } })),
}));

const base: MentionGroup = {
    groupId: 5,
    groupName: "design",
    description: "Designers",
    memberCount: 2,
    memberUserIds: ["me", "u2"],
    createdBy: null,
    tsCreatedAt: null,
    tsUpdatedAt: null,
};
const on = (over: Partial<MentionGroup> = {}): MentionGroup => ({
    ...base,
    myRole: "owner",
    roles: [{ userId: "me", role: "owner" }],
    membersPolicy: "anyone",
    effectivePolicy: "anyone",
    locked: false,
    lockReason: null,
    linkCount: 2,
    ...over,
});

const mount = () =>
    render(
        <CssVarsProvider>
            <I18nProvider>
                <MentionGroupEditor
                    groupId={5}
                    myself={{ userId: "me", teamId: "t" } as never}
                    setMyself={vi.fn()}
                    socket={null}
                    useCM={{} as never}
                    useTEM={{ teamMembers: [], teamMemberProfiles: {} } as never}
                    useUISM={{} as never}
                />
            </I18nProvider>
        </CssVarsProvider>
    );

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
    cleanup();
    state.groups = [];
});

describe("MentionGroupEditor with group links (MIP-2940)", () => {
    it("is the old editor when the group carries no link fields", () => {
        state.groups = [base];
        mount();
        expect(screen.queryByText("Who can change members")).toBeNull();
        expect(screen.queryByText("Linked to")).toBeNull();
        expect(screen.queryByText(/^You:/)).toBeNull();
        expect(api.listGroupLinks).not.toHaveBeenCalled();
    });

    it("shows the role, the setting and the links to an owner", async () => {
        state.groups = [on()];
        mount();
        expect(screen.getByText("You: Owner")).toBeTruthy();
        expect(screen.getByText("Who can change members")).toBeTruthy();
        expect(await screen.findByText("Design review")).toBeTruthy();
        // a place the owner cannot see: no name, no id
        expect(screen.getByText("1 hidden place")).toBeTruthy();
    });

    it("locks the setting with the reason while linked to a private place", () => {
        state.groups = [
            on({
                locked: true,
                effectivePolicy: "managers",
                lockReason: "Linked to a private place",
            }),
        ];
        mount();
        expect(
            screen.getByText(
                "Locked: @design is linked to a private place. Unlink it to choose again."
            )
        ).toBeTruthy();
        const select = screen.getAllByRole("combobox", { name: "Who can change members" })[0];
        expect(
            select.hasAttribute("disabled") || select.getAttribute("aria-disabled") === "true"
        ).toBe(true);
    });

    it("hides adding people from a plain member of an owners-and-managers group", () => {
        state.groups = [
            on({
                myRole: null,
                effectivePolicy: "managers",
                membersPolicy: "managers",
                roles: [],
            }),
        ];
        mount();
        expect(screen.queryByText("Add members")).toBeNull();
        expect(
            screen.getAllByText("Only owners and managers can change this group's members.").length
        ).toBeGreaterThan(0);
    });

    it("unlinks from the settings page", async () => {
        state.groups = [on()];
        mount();
        await screen.findByText("Design review");
        fireEvent.click(screen.getAllByRole("button", { name: "Unlink" })[0]);
        fireEvent.click(screen.getAllByRole("button", { name: "Unlink" }).at(-1)!);
        await waitFor(() =>
            expect(api.removeGroupLink).toHaveBeenCalledWith("tok", {
                link_id: 1,
                keep_people: true,
            })
        );
    });
});
