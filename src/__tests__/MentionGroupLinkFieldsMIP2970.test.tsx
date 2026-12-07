/**
 * MIP-2970: the group-link fields the API added after the first group UI: the lock named
 * (lockReasonCode + lockPlace), "private" on a link, the unlink counts, suspended links with
 * "Re-confirm", who can change members, and which rule refused a change (error_code).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MentionGroupEditor } from "../components/layout/MentionGroupEditor";
import { SyncedGroupsStrip } from "../components/ui/groupLinks/SyncedGroupsStrip";
import { I18nProvider } from "../i18n";
import * as api from "../services/mentionGroupLinksApi";
import { emitGroupRefusal, type MentionGroup } from "../services/mentionGroupsApi";

const state = vi.hoisted(() => ({
    groups: [] as unknown[],
    links: [] as unknown[],
}));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({
        mentionGroups: state.groups,
        updateGroup: vi.fn(async () => ({})),
        deleteGroup: vi.fn(),
        addMembers: vi.fn(),
        removeMember: vi.fn(),
        refresh: vi.fn(async () => {}),
    }),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../services/mentionGroupLinksApi", () => ({
    listGroupLinks: vi.fn(async () => state.links),
    setMentionGroupRole: vi.fn(async () => ({ ok: true, data: {} })),
    removeGroupLink: vi.fn(async () => ({ ok: true, data: { removed: 0 } })),
    reconfirmGroupLink: vi.fn(async () => ({ ok: true, data: { link: {} } })),
}));

const link = (over: Record<string, unknown> = {}) => ({
    linkId: 1,
    groupId: 5,
    groupName: "design",
    targetType: "project",
    targetId: "7",
    role: "viewer",
    createdBy: null,
    tsCreatedAt: null,
    placeName: "Design review",
    ...over,
});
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
    linkCount: 1,
    ...over,
});
const locked = (over: Partial<MentionGroup> = {}) =>
    on({
        locked: true,
        effectivePolicy: "managers",
        lockReason: "Linked to a private place: only owners and managers can change members.",
        lockReasonCode: "locked_private_place",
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
                    useUISM={{} as never}
                    useTEM={
                        {
                            teamMembers: [
                                { userId: "me", userName: "Ken" },
                                { userId: "u2", userName: "Aiko" },
                            ],
                            teamMemberProfiles: {},
                        } as never
                    }
                />
            </I18nProvider>
        </CssVarsProvider>
    );

beforeEach(() => {
    vi.clearAllMocks();
    state.links = [link()];
});
afterEach(() => {
    cleanup();
    state.groups = [];
});

describe("the lock, named (lockReasonCode + lockPlace)", () => {
    it("names a private place the owner can see", async () => {
        state.links = [link({ isPrivate: true })];
        state.groups = [locked({ lockPlace: { targetType: "project", name: "Design review" } })];
        mount();
        expect(
            await screen.findByText(
                "Locked: @design is linked to the private project “Design review”, so only owners and managers change its members. Unlink it to choose again."
            )
        ).toBeTruthy();
    });

    it("says edit access, not private, for a write-role link on an open place", async () => {
        state.links = [link({ isPrivate: false, role: "editor" })];
        state.groups = [locked({ lockPlace: { targetType: "project", name: "Design review" } })];
        mount();
        expect(
            await screen.findByText(
                "Locked: @design is linked to the project “Design review” with edit access, so only owners and managers change its members. Unlink it to choose again."
            )
        ).toBeTruthy();
        expect(screen.queryByText(/private project/)).toBeNull();
    });

    it("says only the place for a person who has no link list", () => {
        state.groups = [
            locked({
                myRole: "manager",
                lockPlace: { targetType: "channel", name: "Launch" },
            }),
        ];
        mount();
        expect(
            screen.getByText(
                "Locked: @design is linked to the chat “Launch”, so only owners and managers change its members."
            )
        ).toBeTruthy();
    });

    it("never names a place the viewer cannot see", () => {
        state.groups = [locked({ myRole: null, lockPlace: null })];
        mount();
        expect(
            screen.getByText(
                "Locked: @design is linked to a place you cannot see, so only owners and managers change its members."
            )
        ).toBeTruthy();
    });

    it("falls back to the English-era sentence when the server sent no code", () => {
        state.groups = [locked({ lockReasonCode: undefined })];
        mount();
        expect(
            screen.getByText(
                "Locked: @design is linked to a private place. Unlink it to choose again."
            )
        ).toBeTruthy();
    });
});

describe("links of a group (Settings > Linked to)", () => {
    it("tags a private link", async () => {
        state.links = [link({ isPrivate: true }), link({ linkId: 2, placeName: "Open one" })];
        state.groups = [on({ linkCount: 2 })];
        mount();
        await screen.findByText("Open one");
        expect(screen.getAllByText("private")).toHaveLength(1);
    });

    it("shows a suspended link with its reason and re-confirms it", async () => {
        state.links = [link({ suspended: true, suspendedReason: "creator_left_team" })];
        state.groups = [on()];
        mount();
        expect(await screen.findByText("Suspended")).toBeTruthy();
        expect(screen.getByText(/The person who linked it left the team\./)).toBeTruthy();
        // the row updates on this page: the list is read again
        const reads = vi.mocked(api.listGroupLinks).mock.calls.length;
        state.links = [link()];
        fireEvent.click(screen.getByRole("button", { name: "Re-confirm" }));
        await waitFor(() =>
            expect(api.reconfirmGroupLink).toHaveBeenCalledWith("tok", { link_id: 1 })
        );
        await waitFor(() =>
            expect(vi.mocked(api.listGroupLinks).mock.calls.length).toBeGreaterThan(reads)
        );
        await waitFor(() => expect(screen.queryByText("Suspended")).toBeNull());
    });

    it("says so when the re-confirm is refused", async () => {
        vi.mocked(api.reconfirmGroupLink).mockResolvedValueOnce({ ok: false, error: "" });
        state.links = [link({ suspended: true, suspendedReason: "creator_lost_rights" })];
        state.groups = [on()];
        mount();
        fireEvent.click(await screen.findByRole("button", { name: "Re-confirm" }));
        expect(
            await screen.findByText(
                "Couldn't re-confirm the link. Only a manager of the place can."
            )
        ).toBeTruthy();
        expect(screen.getByText("Suspended")).toBeTruthy();
    });

    it("tells the unlink dialog who stays and who loses access", async () => {
        state.links = [link({ broughtCount: 3, alsoByHandCount: 2 })];
        state.groups = [on()];
        mount();
        fireEvent.click(await screen.findByRole("button", { name: "Unlink" }));
        // 3 only through the link lose access; 2 also added by hand stay: 5 brought in all
        expect(await screen.findByText(/The 5 people @design brought in stay/)).toBeTruthy();
        expect(
            screen.getByText(/3 people lose access\. 2 who were also added by hand stay\./)
        ).toBeTruthy();
    });

    it("keeps the general wording for a link that carries no counts", async () => {
        state.groups = [on()];
        mount();
        fireEvent.click(await screen.findByRole("button", { name: "Unlink" }));
        expect(
            await screen.findByText("The people @design brought in stay as ordinary members.")
        ).toBeTruthy();
    });
});

describe("who can change members now (whoCanChangeMembers)", () => {
    const who = (over = {}) => ({
        owners: ["me"],
        managers: ["u2"],
        membersPolicy: "managers" as const,
        anyoneCanChange: false,
        editorsActAsOwners: true,
        ...over,
    });

    it("names owners and managers from the team's people", () => {
        state.groups = [on({ whoCanChangeMembers: who() })];
        mount();
        expect(
            screen.getByText(/Can change members now: Owners: Ken · Managers: Aiko/)
        ).toBeTruthy();
    });

    it("says anyone while the group is open", () => {
        state.groups = [
            on({ whoCanChangeMembers: who({ anyoneCanChange: true, membersPolicy: "anyone" }) }),
        ];
        mount();
        expect(screen.getByText(/Can change members now: Anyone on the team/)).toBeTruthy();
    });

    it("says team Editors do not act as owners of a locked group", () => {
        state.groups = [locked({ whoCanChangeMembers: who({ editorsActAsOwners: false }) })];
        mount();
        expect(
            screen.getByText(
                /Team Editors cannot change a locked group unless they are its owner or manager\./
            )
        ).toBeTruthy();
    });

    it("draws nothing when the server sent no such field", () => {
        state.groups = [on()];
        mount();
        expect(screen.queryByText(/Can change members now/)).toBeNull();
    });
});

describe("which rule refused (error_code)", () => {
    it.each([
        ["locked", /This group is locked: it is linked to a private place or gives edit access/],
        ["members_policy_managers", /Only owners and managers can change this group's members\./],
        ["not_owner", /Only the group's owners can do that\./],
    ] as const)("shows the %s rule in words", async (code, text) => {
        state.groups = [on()];
        mount();
        act(() => emitGroupRefusal(code));
        const alert = await screen.findAllByRole("alert");
        expect(alert.some((a) => text.test(a.textContent ?? ""))).toBe(true);
    });
});

describe("a suspended link on the place's list", () => {
    const strip = (links: unknown[], canUnlink = true) =>
        render(
            <CssVarsProvider>
                <I18nProvider>
                    <SyncedGroupsStrip
                        accessToken="tok"
                        byUser={{}}
                        canUnlink={canUnlink}
                        links={links as never}
                        placeName="Design review"
                        zIndex={1500}
                        onChanged={vi.fn()}
                    />
                </I18nProvider>
            </CssVarsProvider>
        );

    it("flags it for a manager of the place, who can Re-confirm", async () => {
        strip([link({ suspended: true, suspendedReason: "creator_lost_rights" })]);
        expect(screen.getByText("Suspended")).toBeTruthy();
        expect(screen.getByText(/can no longer manage the place/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Re-confirm" }));
        await waitFor(() => expect(api.reconfirmGroupLink).toHaveBeenCalled());
    });

    it("shows nothing about it to a viewer the server sent no flag", () => {
        strip([link()], false);
        expect(screen.queryByText("Suspended")).toBeNull();
        expect(screen.queryByRole("button", { name: "Re-confirm" })).toBeNull();
    });
});
