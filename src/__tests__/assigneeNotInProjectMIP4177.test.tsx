/** An assignee list shows who is outside the project, and asks before assigning them (MIP-4177). */
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AddToProjectHost } from "../features/tasks/components/assignee/AddToProjectHost";
import { askToAddToProject } from "../features/tasks/components/assignee/addToProjectStore";
import { ACTeamUsers } from "../features/tasks/components/autocompletes/ACTeamUsers";
import { AssigneeAutocomplete } from "../features/tasks/components/table/cellEditors";
import { resetProjectPeople } from "../hooks/tasks/useProjectPeople";
import { I18nProvider } from "../i18n";
import { UserProps } from "../types/admin";
import { TaskProps } from "../types/tasks";

const get = vi.hoisted(() => vi.fn());
const add = vi.hoisted(() => vi.fn());
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));
vi.mock("../services/addMembersWithNotice", () => ({ addMembersToProjectWithNotice: add }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));

const person = (userId: string, userName: string) =>
    ({ userId, userName, userEmail: `${userId}@example.com`, teamId: "team" }) as UserProps;
const me = person("me", "Mika");
const member = person("m1", "Noor");
const outsider = person("x1", "Abe");
const team = [outsider, me, member];

const project = (over: Record<string, unknown> = {}) => ({
    data: {
        projectName: "Apollo",
        teamId: "team",
        ownerUserId: "me",
        archived: false,
        projectMembers: [
            { userId: "me", memberRole: "viewer" },
            { userId: "m1", memberRole: "viewer" },
        ],
        ...over,
    },
});

beforeEach(() => {
    resetProjectPeople();
    askToAddToProject(null);
    get.mockReset();
    get.mockResolvedValue(project());
    add.mockReset();
    // As the server: once added, the next read lists them.
    add.mockImplementation(async () => {
        get.mockResolvedValue(
            project({
                projectMembers: [{ userId: "me" }, { userId: "m1" }, { userId: "x1" }],
            })
        );
        return { addedIds: ["x1"], failedIds: [] };
    });
});

const Field = ({
    first = null,
    onSet = () => {},
}: {
    first?: UserProps | null;
    onSet?: (user: UserProps | null) => void;
}) => {
    const [user, setUser] = useState(first);
    const [open, setOpen] = useState(false);
    return (
        <I18nProvider>
            <ACTeamUsers
                assigneeScope={{ accessToken: "t", projectId: 7 }}
                initialUser={user}
                isOpenTeamMembersList={open}
                myself={me}
                setIsOpenTeamMembersList={setOpen}
                setTaskContent={() => {}}
                taskContent={{ id: "1" } as unknown as TaskProps}
                useTEM={{ teamMembers: team, teamMemberProfiles: {} }}
                setUser={(next) => {
                    setUser(next);
                    onSet(next);
                }}
                isAssignee
            />
            <AddToProjectHost myself={me} socket={null} />
        </I18nProvider>
    );
};

const options = () => screen.queryAllByRole("option").map((o) => o.textContent ?? "");
const open = async () => userEvent.click(screen.getByRole("combobox"));
const pick = async (name: string) => {
    await open();
    await userEvent.click(await screen.findByRole("option", { name: new RegExp(name) }));
};
const MARK = "Not in this project";

describe("the assignee field", () => {
    it("lists the project's people first, then the rest of the team, marked", async () => {
        render(<Field />);
        await open();
        await waitFor(() => expect(options()).toHaveLength(3));
        expect(options()[0]).toContain("Mika");
        expect(options()[1]).toContain("Noor");
        expect(options()[2]).toContain("Abe");
        expect(options().map((o) => o.includes(MARK))).toEqual([false, false, true]);
    });

    it("assigns a member at once", async () => {
        const onSet = vi.fn();
        render(<Field onSet={onSet} />);
        await pick("Noor");
        expect(onSet).toHaveBeenCalledWith(member);
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("asks first, and a yes adds the person and then assigns them", async () => {
        const onSet = vi.fn();
        render(<Field onSet={onSet} />);
        await pick("Abe");
        expect(await screen.findByText("Add Abe to Apollo and assign?")).toBeInTheDocument();
        expect(onSet).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: "Add and assign" }));
        await waitFor(() => expect(onSet).toHaveBeenCalledWith(outsider));
        expect(add).toHaveBeenCalledWith(
            expect.objectContaining({ projectId: 7, memberIds: ["x1"] })
        );
        await waitFor(() => expect(screen.queryByText(MARK)).toBeNull());
    });

    it("changes nothing on cancel", async () => {
        const onSet = vi.fn();
        render(<Field onSet={onSet} />);
        await pick("Abe");
        await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
        expect(add).not.toHaveBeenCalled();
        expect(onSet).not.toHaveBeenCalled();
    });

    it("keeps the question open with the reason when the add fails", async () => {
        add.mockResolvedValue({ addedIds: [], failedIds: ["x1"] });
        const onSet = vi.fn();
        render(<Field onSet={onSet} />);
        await pick("Abe");
        await userEvent.click(await screen.findByRole("button", { name: "Add and assign" }));
        expect(await screen.findByText(/Could not add them/)).toBeInTheDocument();
        expect(onSet).not.toHaveBeenCalled();
    });

    it.each([
        ["an archived project", { archived: true }],
        ["a project of another team", { teamId: "other" }],
        [
            "a guest",
            { ownerUserId: "m1", projectMembers: [{ userId: "me", memberRole: "guest" }] },
        ],
        [
            "a guest named beside the roster",
            { ownerUserId: "m1", projectMembers: [], projectGuestIds: ["me"] },
        ],
    ])("tells the person to ask a member, and assigns nothing: %s", async (_, over) => {
        get.mockResolvedValue(project(over));
        const onSet = vi.fn();
        render(<Field onSet={onSet} />);
        await pick("Abe");
        expect(await screen.findByText("Abe is not in Apollo")).toBeInTheDocument();
        expect(screen.getByText("Ask a project member to add them.")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "OK" }));
        expect(add).not.toHaveBeenCalled();
        expect(onSet).not.toHaveBeenCalled();
    });

    // MIP-4315: an admitted guest is named beside the roster, not in it.
    it("marks no admitted guest, in the list or under the field", async () => {
        get.mockResolvedValue(project({ projectGuestIds: ["x1"] }));
        render(<Field first={outsider} />);
        await open();
        await waitFor(() => expect(options()).toHaveLength(3));
        expect(options().some((o) => o.includes(MARK))).toBe(false);
        expect(screen.queryByText(MARK)).toBeNull();
    });

    it("marks somebody already assigned, with a way to add them", async () => {
        const onSet = vi.fn();
        render(<Field first={outsider} onSet={onSet} />);
        await userEvent.click(await screen.findByRole("button", { name: "Add to project" }));
        expect(await screen.findByText("Add Abe to Apollo?")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Add" }));
        await waitFor(() => expect(screen.queryByText(MARK)).toBeNull());
        expect(onSet).not.toHaveBeenCalled();
    });

    it("marks nobody when the members cannot be read", async () => {
        get.mockRejectedValue(new Error("404"));
        vi.spyOn(console, "error").mockImplementation(() => {});
        const onSet = vi.fn();
        render(<Field onSet={onSet} />);
        await open();
        await waitFor(() => expect(options()).toHaveLength(3));
        expect(options().some((o) => o.includes(MARK))).toBe(false);
    });
});

describe("the assignee cell of the task table", () => {
    it("asks before it assigns somebody outside the row's project", async () => {
        const onChange = vi.fn();
        render(
            <I18nProvider>
                <AssigneeAutocomplete
                    members={team}
                    projectId={7}
                    value={null}
                    viewer={me}
                    open
                    onChange={onChange}
                />
                <AddToProjectHost myself={me} socket={null} />
            </I18nProvider>
        );
        await userEvent.click(await screen.findByRole("option", { name: /Abe/ }));
        expect(onChange).not.toHaveBeenCalled();
        await userEvent.click(await screen.findByRole("button", { name: "Add and assign" }));
        await waitFor(() => expect(onChange).toHaveBeenCalledWith(outsider));
    });
});
