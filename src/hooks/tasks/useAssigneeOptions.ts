import { useCallback, useMemo } from "react";

import { sortMembersMyselfFirst } from "../../components/editors/mentionHelpers";
import { UserProps } from "../../types/admin";
import { useProjectPeople } from "./useProjectPeople";

export type AssigneeScope = {
    /** The project the task is in. Without one nobody is marked. */
    projectId: number | null | undefined;
    accessToken: string | null;
    /** The z-index of the dialog this field is in: the question opens above it. */
    hostZIndex?: number;
};

/**
 * What an ASSIGNEE list shows (MIP-4177): the whole team, the project's members first and the
 * rest after them, each of those marked. While the members are not known (loading the first
 * time, nothing is offered; a failed or refused read) nobody is marked.
 *
 * Does not fetch by itself: call `refresh` when the list opens.
 */
export const useAssigneeOptions = (input: {
    scope: AssigneeScope | undefined;
    teamMembers: readonly UserProps[];
    viewer: { userId?: string | null; teamId?: string | null };
}) => {
    const { scope, teamMembers, viewer } = input;
    const { people, loading, refresh } = useProjectPeople(
        scope?.projectId,
        scope?.accessToken ?? null,
        viewer
    );

    const isOutside = useCallback(
        (userId: string) => people !== null && !people.memberIds.has(String(userId)),
        [people]
    );

    // Another team's person cannot be added to a project: not offered unless already in it.
    const isExternal = useCallback(
        (userId: string) =>
            teamMembers.some((member) => member.userId === userId && member.isExternal === true),
        [teamMembers]
    );

    const options = useMemo(() => {
        if (loading) return [];
        const sorted = sortMembersMyselfFirst([...teamMembers], viewer.userId ?? "");
        return [
            ...sorted.filter((member) => !isOutside(member.userId)),
            ...sorted.filter((member) => isOutside(member.userId) && member.isExternal !== true),
        ];
    }, [loading, teamMembers, viewer.userId, isOutside]);

    return {
        options,
        loading,
        refresh,
        people,
        isOutside,
        isExternal,
        /** The one the rest of the team begins with, for the line above it. */
        firstOutsideId: options.find((member) => isOutside(member.userId))?.userId,
    };
};
