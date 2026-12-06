/**
 * MIP-2940: a multi-person DM can be filled from a mention group, one time. The picker is offered
 * only while the team's groups carry the group-link fields.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ModalCreateMDM } from "../features/chat/components/modals/ModalCreateMDM";
import { I18nProvider } from "../i18n";

const state = vi.hoisted(() => ({ groups: [] as unknown[] }));

vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: state.groups }),
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../features/admin/services/popTeamMembers", () => ({ popTeamMembers: vi.fn() }));
vi.mock("../features/chat/services/createMDMChatGroup", () => ({ createMDMChatGroup: vi.fn() }));

const people = ["u1", "u2", "u3"].map((id) => ({
    userId: id,
    userName: `Person ${id}`,
    userEmail: `${id}@x.test`,
}));
const group = {
    groupId: 5,
    groupName: "design",
    description: "",
    memberCount: 2,
    memberUserIds: ["u1", "u2"],
};

const mount = () =>
    render(
        <CssVarsProvider>
            <I18nProvider>
                <ModalCreateMDM
                    open
                    myself={{ userId: "me", teamId: "t1" } as never}
                    setMyself={vi.fn()}
                    setOpen={vi.fn()}
                    socket={null}
                    useCM={{} as never}
                    useTEM={{ teamMembers: people } as never}
                    useUISM={{} as never}
                />
            </I18nProvider>
        </CssVarsProvider>
    );

afterEach(cleanup);

describe("ModalCreateMDM group fill", () => {
    it("offers no group while the fields are absent", () => {
        state.groups = [group];
        mount();
        expect(screen.queryByText("Choose a @group")).toBeNull();
    });

    it("fills the selection with the group's people", async () => {
        state.groups = [{ ...group, membersPolicy: "anyone", myRole: null }];
        mount();
        fireEvent.click(screen.getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "@design · 2" }));
        expect(await screen.findAllByText("Person u1")).not.toHaveLength(0);
        expect(screen.getAllByText("Person u2").length).toBeGreaterThan(0);
    });
});
