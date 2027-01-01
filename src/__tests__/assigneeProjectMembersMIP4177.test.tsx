/** An assignee list has the project's members only (MIP-4177). */
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ACTeamUsers } from "../features/tasks/components/autocompletes/ACTeamUsers";
import { AssigneeAutocomplete } from "../features/tasks/components/table/cellEditors";
import { resetProjectMemberIdsCache } from "../hooks/tasks/useProjectMemberIds";
import { I18nProvider } from "../i18n";
import { UserProps } from "../types/admin";
import { TaskProps } from "../types/tasks";

const roster = vi.hoisted(() => vi.fn());
vi.mock("../features/tasks/services/loadProjectMemberIds", () => ({
    loadProjectMemberIds: roster,
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));

const person = (userId: string, userName: string) =>
    ({ userId, userName, userEmail: `${userId}@example.com` }) as UserProps;
const me = person("me", "Mika");
const member = person("m1", "Noor");
const owner = person("o1", "Omar");
const outsider = person("x1", "Pia");
const team = [me, member, owner, outsider];

beforeEach(() => {
    resetProjectMemberIdsCache();
    roster.mockReset();
    roster.mockResolvedValue(["me", "m1"]);
});

const Field = ({
    first = null,
    isAssignee = true,
    dropDisallowed = false,
    onSet = () => {},
}: {
    first?: UserProps | null;
    isAssignee?: boolean;
    dropDisallowed?: boolean;
    onSet?: (user: UserProps | null) => void;
}) => {
    const [user, setUser] = useState(first);
    const [open, setOpen] = useState(false);
    return (
        <I18nProvider>
            <ACTeamUsers
                initialUser={user}
                isAssignee={isAssignee}
                isOpenTeamMembersList={open}
                myself={me}
                setIsOpenTeamMembersList={setOpen}
                setTaskContent={() => {}}
                taskContent={{ id: "1" } as unknown as TaskProps}
                useTEM={{ teamMembers: team, teamMemberProfiles: {} }}
                assigneeScope={
                    isAssignee
                        ? {
                              accessToken: "t",
                              dropDisallowed,
                              ownerUserId: "o1",
                              projectId: 7,
                          }
                        : undefined
                }
                setUser={(next) => {
                    setUser(next);
                    onSet(next);
                }}
            />
        </I18nProvider>
    );
};

const options = () => screen.queryAllByRole("option").map((o) => o.textContent ?? "");
const names = () =>
    team.map((p) => p.userName).filter((n) => options().some((o) => o.includes(n)));
const open = async () => userEvent.click(screen.getByRole("combobox"));

describe("the assignee field", () => {
    it("offers the project's members and its owner, not the rest of the team", async () => {
        render(<Field />);
        await open();
        await waitFor(() => expect(names()).toEqual(["Mika", "Noor", "Omar"]));
    });

    it("keeps a non-member who is assigned, and lets them be taken off for good", async () => {
        const onSet = vi.fn();
        render(<Field first={outsider} onSet={onSet} />);
        await open();
        await waitFor(() => expect(names()).toEqual(["Mika", "Noor", "Omar", "Pia"]));
        await userEvent.click(screen.getByTitle("Clear"));
        expect(onSet).toHaveBeenCalledWith(null);
        await userEvent.tab();
        await open();
        await waitFor(() => expect(names()).toEqual(["Mika", "Noor", "Omar"]));
    });

    it("offers nobody new while the project's members are not known, and says so", async () => {
        roster.mockResolvedValue(null);
        render(<Field />);
        await open();
        await waitFor(() => expect(names()).toEqual(["Omar"]));
        await userEvent.type(screen.getByRole("combobox"), "Noor");
        await waitFor(() => expect(screen.getByText(/could not be loaded/)).toBeInTheDocument());
    });

    it("takes a non-member off a task that is being created", async () => {
        const onSet = vi.fn();
        render(<Field first={outsider} dropDisallowed onSet={onSet} />);
        await waitFor(() => expect(onSet).toHaveBeenCalledWith(null));
    });

    it("leaves the reporter list the whole team", async () => {
        render(<Field first={me} isAssignee={false} />);
        await open();
        await waitFor(() => expect(names()).toEqual(["Mika", "Noor", "Omar", "Pia"]));
        expect(roster).not.toHaveBeenCalled();
    });
});

describe("the assignee cell of the task table", () => {
    it("offers the row's project's members", async () => {
        render(
            <I18nProvider>
                <AssigneeAutocomplete
                    members={team}
                    projectId={7}
                    value={null}
                    viewerUserId="me"
                    open
                    onChange={() => {}}
                />
            </I18nProvider>
        );
        await waitFor(() => expect(names()).toEqual(["Mika", "Noor"]));
        expect(roster).toHaveBeenCalledWith(7, "t");
    });
});
