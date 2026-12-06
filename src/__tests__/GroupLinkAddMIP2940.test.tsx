/**
 * MIP-2940: "Add a mention group" in a note's sharing dialog and a team folder. It shows nothing
 * for a team without group links, and offers keep-in-sync or add-now once a group is picked.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GroupLinkAdd } from "../components/ui/groupLinks/GroupLinkAdd";
import { I18nProvider } from "../i18n";
import * as linksApi from "../services/mentionGroupLinksApi";
import type { MentionGroup } from "../services/mentionGroupsApi";

const state = vi.hoisted(() => ({ groups: [] as unknown[] }));

vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: state.groups }),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../services/mentionGroupLinksApi", () => ({
    previewGroupLink: vi.fn(async () => ({ eligible: 3, alreadyIn: 1, sample: [] })),
    createGroupLink: vi.fn(async () => ({ ok: true, data: { link: {}, added: 2, alreadyIn: 1 } })),
}));

const base: MentionGroup = {
    groupId: 5,
    groupName: "design",
    description: "",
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

const mount = (onAddOnce = vi.fn(async () => true), onLinked = vi.fn()) => {
    render(
        <CssVarsProvider>
            <I18nProvider>
                <GroupLinkAdd
                    canLink
                    place="note"
                    privatePlace={false}
                    targetId="9"
                    targetType="personal_note"
                    onAddOnce={onAddOnce}
                    onLinked={onLinked}
                />
            </I18nProvider>
        </CssVarsProvider>
    );
    return { onAddOnce, onLinked };
};

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("GroupLinkAdd", () => {
    it("renders nothing while the groups carry no link fields", () => {
        state.groups = [base];
        const { container } = render(
            <CssVarsProvider>
                <I18nProvider>
                    <GroupLinkAdd
                        canLink
                        place="note"
                        privatePlace={false}
                        targetId="9"
                        targetType="personal_note"
                        onAddOnce={vi.fn()}
                        onLinked={vi.fn()}
                    />
                </I18nProvider>
            </CssVarsProvider>
        );
        expect(container.textContent).toBe("");
    });

    it("links the group in sync mode with the viewer role id", async () => {
        state.groups = [withLinks];
        const { onLinked } = mount();
        fireEvent.click(screen.getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "@design" }));
        fireEvent.click(await screen.findByRole("button", { name: "Link @design" }));
        await waitFor(() => expect(onLinked).toHaveBeenCalled());
        expect(linksApi.createGroupLink).toHaveBeenCalledWith(
            "tok",
            expect.objectContaining({ target_type: "personal_note", target_id: "9", role: "3" })
        );
    });

    it("adds the people once without making a link", async () => {
        state.groups = [withLinks];
        const { onAddOnce } = mount();
        fireEvent.click(screen.getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "@design" }));
        fireEvent.click(await screen.findByLabelText(/Add these 2 people now/));
        fireEvent.click(await screen.findByRole("button", { name: "Add 2 people" }));
        await waitFor(() => expect(onAddOnce).toHaveBeenCalledWith(["u1", "u2", "u3"], "viewer"));
        expect(linksApi.createGroupLink).not.toHaveBeenCalled();
    });
});
