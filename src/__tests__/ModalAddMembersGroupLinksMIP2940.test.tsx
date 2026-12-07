/**
 * MIP-2940: the invite picker offers mention groups only when the server sent the group-link
 * fields. A team without the switch sees today's picker, byte for byte: no group row, no choice.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ModalAddMembers } from "../features/chat/components/modals/ModalAddMembers";
import { I18nProvider } from "../i18n";
import * as linksApi from "../services/mentionGroupLinksApi";
import type { MentionGroup } from "../services/mentionGroupsApi";

const state = vi.hoisted(() => ({ groups: [] as unknown[] }));

vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: state.groups }),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../services/mentionGroupLinksApi", () => ({
    previewGroupLink: vi.fn(async () => ({ eligible: 3, alreadyIn: 1, sample: [] })),
    createGroupLink: vi.fn(async () => ({
        ok: true,
        data: { link: {}, added: 2, alreadyIn: 1 },
    })),
}));

const base: MentionGroup = {
    groupId: 5,
    groupName: "design",
    description: "Designers",
    memberCount: 3,
    memberUserIds: ["u1", "u2", "u3"],
    createdBy: null,
    tsCreatedAt: null,
    tsUpdatedAt: null,
};
const withLinks: MentionGroup = {
    ...base,
    myRole: "owner",
    roles: [],
    membersPolicy: "anyone",
    effectivePolicy: "anyone",
    locked: false,
    lockReason: null,
    linkCount: 0,
};

const people = ["u1", "u2", "u3", "u4"].map((id) => ({
    userId: id,
    userName: `Person ${id}`,
    userEmail: `${id}@x.test`,
}));

const mount = (over: Record<string, unknown> = {}) =>
    render(
        <CssVarsProvider>
            <I18nProvider>
                <ModalAddMembers
                    chat={{ chatType: 2, chatId: "c" } as never}
                    myself={{ userId: "me", teamId: "t1" } as never}
                    setMyself={vi.fn()}
                    setOpen={vi.fn()}
                    socket={null}
                    useCM={{} as never}
                    useTEM={{ teamMembers: people, teamMemberProfiles: {} } as never}
                    useUISM={{} as never}
                    groupTarget={{
                        teamId: "t1",
                        targetType: "project",
                        targetId: "7",
                        isPrivate: true,
                        canLink: true,
                        roles: ["viewer", "editor"],
                    }}
                    open
                    onAdd={vi.fn(async () => true)}
                    {...over}
                />
            </I18nProvider>
        </CssVarsProvider>
    );

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
    cleanup();
    state.groups = [];
});

describe("ModalAddMembers with mention groups (MIP-2940)", () => {
    it("shows no group row and no choice while the switch is off for the team", () => {
        state.groups = [base];
        mount();
        expect(screen.queryByText("@design")).toBeNull();
        expect(screen.queryByText("Keep in sync")).toBeNull();
        expect(screen.getByPlaceholderText("Search team members...")).toBeTruthy();
    });

    it("shows no group row when the host is not a place a group can link to", () => {
        state.groups = [withLinks];
        mount({ groupTarget: undefined });
        expect(screen.queryByText("@design")).toBeNull();
    });

    it("offers the group and the keep-in-sync choice when the fields are present", async () => {
        state.groups = [withLinks];
        mount();
        fireEvent.click(screen.getByText("@design"));
        expect(await screen.findByText("Keep in sync")).toBeTruthy();
        expect(screen.getByText(/This project is private\./)).toBeTruthy();
        // the server's preview gives N: 3 eligible minus 1 already in
        await waitFor(() => expect(screen.getByText("Add these 2 people now")).toBeTruthy());
    });

    it("links the group on confirm and does not add people by hand", async () => {
        state.groups = [withLinks];
        const onAdd = vi.fn(async () => true);
        const onLinked = vi.fn();
        mount({ onAdd, onLinked });
        fireEvent.click(screen.getByText("@design"));
        fireEvent.click(await screen.findByRole("button", { name: "Link @design" }));
        await waitFor(() => expect(onLinked).toHaveBeenCalled());
        expect(linksApi.createGroupLink).toHaveBeenCalledWith(
            "tok",
            expect.objectContaining({ group_id: 5, target_type: "project", target_id: "7" })
        );
        expect(onAdd).not.toHaveBeenCalled();
    });

    it("adds the people one time, with no link, when that choice is picked", async () => {
        state.groups = [withLinks];
        const onAdd = vi.fn(async () => true);
        mount({ onAdd });
        fireEvent.click(screen.getByText("@design"));
        fireEvent.click(await screen.findByLabelText(/Add these/));
        fireEvent.click(screen.getByRole("button", { name: "Add Members" }));
        await waitFor(() => expect(onAdd).toHaveBeenCalled());
        expect(onAdd).toHaveBeenCalledWith(["u1", "u2", "u3"]);
        expect(linksApi.createGroupLink).not.toHaveBeenCalled();
    });

    it("offers only the one-time choice to someone who cannot manage the place", async () => {
        state.groups = [withLinks];
        mount({
            groupTarget: {
                teamId: "t1",
                targetType: "channel",
                targetId: "c",
                isPrivate: false,
                canLink: false,
            },
        });
        fireEvent.click(screen.getByText("@design"));
        await screen.findByText(/Add these/);
        expect(screen.queryByText("Keep in sync")).toBeNull();
    });

    describe("warning about who decides access (MIP-2976)", () => {
        const managed: MentionGroup = {
            ...withLinks,
            membersPolicy: "managers",
            effectivePolicy: "managers",
            roles: [
                { userId: "u1", role: "owner" },
                { userId: "u2", role: "manager" },
            ],
        };
        const openPlace = {
            teamId: "t1",
            targetType: "project" as const,
            targetId: "7",
            isPrivate: false,
            canLink: true,
            roles: ["viewer" as const, "editor" as const],
        };

        it("shows the warning with who can change the group, only with the link option on", async () => {
            state.groups = [managed];
            mount({ groupTarget: openPlace });
            expect(screen.queryByText("Check who will decide access here")).toBeNull();
            fireEvent.click(screen.getByText("@design"));
            expect(await screen.findByText("Check who will decide access here")).toBeTruthy();
            expect(
                screen.getByText(/\(owners and managers\) will also decide who gets access/)
            ).toBeTruthy();
            expect(screen.getByText("Right now: Person u1, Person u2.")).toBeTruthy();
            fireEvent.click(screen.getByLabelText(/Add these/));
            expect(screen.queryByText("Check who will decide access here")).toBeNull();
        });

        it("uses the stronger text for a private place", async () => {
            state.groups = [managed];
            mount();
            fireEvent.click(screen.getByText("@design"));
            expect(
                await screen.findByText(/This project is private\..*cannot control that/)
            ).toBeTruthy();
        });

        it("says anyone on the team when the group is open to everyone and the place is public", async () => {
            state.groups = [withLinks];
            mount({ groupTarget: openPlace });
            fireEvent.click(screen.getByText("@design"));
            expect(
                await screen.findByText(/Anyone on your team can change @design's members/)
            ).toBeTruthy();
            expect(screen.queryByText(/Right now/)).toBeNull();
        });

        it("says so when the group has no owner", async () => {
            state.groups = [{ ...managed, roles: [] }];
            mount({ groupTarget: openPlace });
            fireEvent.click(screen.getByText("@design"));
            expect(await screen.findByText(/has no owner, so team admins manage it/)).toBeTruthy();
        });

        it("'Add the people once instead' switches the choice and removes the warning", async () => {
            state.groups = [managed];
            const onAdd = vi.fn(async () => true);
            mount({ onAdd });
            fireEvent.click(screen.getByText("@design"));
            fireEvent.click(
                await screen.findByRole("button", { name: "Add the people once instead" })
            );
            expect(screen.queryByText("Check who will decide access here")).toBeNull();
            expect((screen.getByLabelText(/Add these/) as HTMLInputElement).checked).toBe(true);
            fireEvent.click(screen.getByRole("button", { name: "Add Members" }));
            await waitFor(() => expect(onAdd).toHaveBeenCalled());
            expect(linksApi.createGroupLink).not.toHaveBeenCalled();
        });

        it("shows no warning to someone who can only add the people once", async () => {
            state.groups = [managed];
            mount({ groupTarget: { ...openPlace, canLink: false } });
            fireEvent.click(screen.getByText("@design"));
            await screen.findByText(/Add these/);
            expect(screen.queryByText("Check who will decide access here")).toBeNull();
        });
    });
});
