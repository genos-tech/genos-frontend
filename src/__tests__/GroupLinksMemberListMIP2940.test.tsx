/**
 * MIP-2940: the member list's "via @group" line, the "Synced with" strip and the unlink dialog.
 * With the switch off (no link fields on the groups) none of them draws or asks the server.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SyncedGroupsStrip } from "../components/ui/groupLinks/SyncedGroupsStrip";
import { ViaGroupLine } from "../components/ui/groupLinks/ViaGroupLine";
import { usePlaceGroupLinks } from "../hooks/common/usePlaceGroupLinks";
import { I18nProvider } from "../i18n";
import * as api from "../services/mentionGroupLinksApi";

const state = vi.hoisted(() => ({ groups: [] as unknown[] }));
vi.mock("../context/MentionGroupsContext", () => ({
    useMentionGroupsContext: () => ({ mentionGroups: state.groups }),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../services/mentionGroupLinksApi", () => ({
    listPlaceLinks: vi.fn(async () => ({ links: [], members: [] })),
    removeGroupLink: vi.fn(async () => ({ ok: true, data: { removed: 0 } })),
}));

const wrap = (ui: React.ReactNode) => (
    <CssVarsProvider>
        <I18nProvider>{ui}</I18nProvider>
    </CssVarsProvider>
);
const link = {
    linkId: 9,
    groupId: 5,
    groupName: "design",
    targetType: "project" as const,
    targetId: "7",
    role: "viewer",
    createdBy: null,
    tsCreatedAt: null,
};
const byUser = {
    a: { userId: "a", via: [{ groupId: 5, groupName: "design" }], alsoByHand: false },
    b: { userId: "b", via: [{ groupId: 5, groupName: "design" }], alsoByHand: true },
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
    cleanup();
    state.groups = [];
});

describe("usePlaceGroupLinks", () => {
    const target = { teamId: "t", targetType: "project" as const, targetId: "7" };
    it("asks nothing while the groups carry no link fields", () => {
        state.groups = [{ groupId: 5 }];
        const { result } = renderHook(() => usePlaceGroupLinks(target, true));
        expect(result.current.enabled).toBe(false);
        expect(api.listPlaceLinks).not.toHaveBeenCalled();
    });
    it("loads the place's links when the fields are there", async () => {
        state.groups = [{ groupId: 5, membersPolicy: "anyone" }];
        renderHook(() => usePlaceGroupLinks(target, true));
        await waitFor(() => expect(api.listPlaceLinks).toHaveBeenCalledTimes(1));
    });
});

describe("ViaGroupLine", () => {
    it("draws nothing for a person no group holds", () => {
        const { container } = render(wrap(<ViaGroupLine member={undefined} />));
        expect(container.textContent).toBe("");
    });
    it("names the groups and 'also added by hand'", () => {
        render(wrap(<ViaGroupLine member={byUser.b} />));
        expect(screen.getByText("via @design")).toBeTruthy();
        expect(screen.getByText(/also added by hand/)).toBeTruthy();
    });
});

describe("SyncedGroupsStrip", () => {
    const mount = (over = {}) =>
        render(
            wrap(
                <SyncedGroupsStrip
                    accessToken="tok"
                    byUser={byUser}
                    canUnlink
                    links={[link]}
                    placeName="Design review"
                    zIndex={2000}
                    onChanged={vi.fn()}
                    {...over}
                />
            )
        );
    it("renders nothing without links", () => {
        const { container } = mount({ links: [] });
        expect(container.textContent).toBe("");
    });
    it("shows the strip and hides Unlink from a person who cannot manage the place", () => {
        mount({ canUnlink: false });
        expect(screen.getByText("Synced with @design · 2 people")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Unlink" })).toBeNull();
    });
    it("unlinks and removes the people when that choice is made", async () => {
        const onChanged = vi.fn();
        mount({ onChanged });
        fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
        expect(await screen.findByText("Unlink @design from Design review?")).toBeTruthy();
        expect(screen.getByText(/The 2 people @design brought in stay/)).toBeTruthy();
        fireEvent.click(screen.getByLabelText(/Remove the people @design brought in/));
        expect(
            screen.getByText(/1 people lose access. 1 who were also added by hand stay/)
        ).toBeTruthy();
        fireEvent.click(screen.getAllByRole("button", { name: "Unlink" }).at(-1)!);
        await waitFor(() => expect(onChanged).toHaveBeenCalled());
        expect(api.removeGroupLink).toHaveBeenCalledWith("tok", {
            link_id: 9,
            keep_people: false,
        });
    });
    it("shows the server's reason when the unlink is refused and changes nothing", async () => {
        vi.mocked(api.removeGroupLink).mockResolvedValueOnce({
            ok: false,
            error: "Could not remove everyone, nothing changed. Try again.",
        });
        const onChanged = vi.fn();
        mount({ onChanged });
        fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
        await screen.findByText("Unlink @design from Design review?");
        fireEvent.click(screen.getAllByRole("button", { name: "Unlink" }).at(-1)!);
        expect(await screen.findByText(/nothing changed/)).toBeTruthy();
        expect(onChanged).not.toHaveBeenCalled();
    });
});
