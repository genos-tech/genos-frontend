import { useEffect, useMemo } from "react";

import { sortMembersMyselfFirst } from "../../components/editors/mentionHelpers";
import {
    allowedCollaboratorIds,
    collaboratorOptions,
} from "../../features/tasks/utils/collaboratorCandidates";
import { UserProps } from "../../types/admin";
import { ProjectMemberViewer, useProjectMemberIds } from "./useProjectMemberIds";

export type AssigneeScope = {
    /** The project the task is in. Without one there is no rule: the whole team. */
    projectId: number | null | undefined;
    accessToken: string | null;
    ownerUserId?: string | null;
};

/**
 * Who an ASSIGNEE list offers (MIP-4177): the project's members and its owner,
 * plus whoever holds the field now, so somebody assigned before they left the
 * project (or from elsewhere, which the server still accepts for a teammate)
 * stays visible and can be taken off. While the roster is unknown (loading,
 * or the request failed) nobody else is offered.
 *
 * Does not fetch by itself: call `refresh` when the list opens.
 */
export const useAssigneeOptions = (input: {
    scope: AssigneeScope | undefined;
    teamMembers: readonly UserProps[];
    current: UserProps | null;
    viewer: ProjectMemberViewer;
}) => {
    const { scope, teamMembers, current, viewer } = input;
    const projectId = scope?.projectId ?? null;
    const ownerUserId = scope?.ownerUserId;
    const { ids, loading, refresh } = useProjectMemberIds(
        projectId,
        scope?.accessToken ?? null,
        viewer
    );

    const allowed = useMemo(
        () => allowedCollaboratorIds({ memberIds: ids, ownerUserId, holderIds: [] }),
        [ids, ownerUserId]
    );
    const options = useMemo(
        () =>
            sortMembersMyselfFirst(
                projectId === null
                    ? [...teamMembers]
                    : collaboratorOptions({
                          teamMembers,
                          allowed,
                          selected: current ? [current] : [],
                      }),
                viewer.userId ?? ""
            ),
        [projectId, teamMembers, allowed, current, viewer.userId]
    );

    return {
        options,
        loading,
        refresh,
        /** The roster is known: `isMember` can be trusted. */
        known: ids !== null,
        isMember: (userId: string) => allowed.has(String(userId)),
    };
};

/**
 * For a task being CREATED, which holds nobody saved: an assignee the chosen
 * project does not admit (the project was switched) is taken off.
 */
export const useDropNonMemberAssignee = (input: {
    enabled: boolean;
    projectId: number | null | undefined;
    current: UserProps | null;
    known: boolean;
    refresh: () => void;
    isMember: (userId: string) => boolean;
    drop: () => void;
}) => {
    const { enabled, projectId, current, known, refresh, isMember, drop } = input;
    const currentId = current?.userId;
    useEffect(() => {
        if (enabled && currentId) refresh();
    }, [enabled, currentId, projectId, refresh]);
    const outside = enabled && known && !!currentId && !isMember(currentId);
    // Every render while it holds, not once: the collaborator picker drops its own people from
    // the same form copy at the same moment, and its write can put the assignee back.
    useEffect(() => {
        if (outside) drop();
    });
};
