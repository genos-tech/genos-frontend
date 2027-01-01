/** Picking somebody who is not in the project asks before it assigns (MIP-4177). */
import { useCallback } from "react";

import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import { useAssigneeOptions } from "../../../../hooks/tasks/useAssigneeOptions";
import { g } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { DIAGRAM_DEFAULT_Z_INDEX, useDiagramZIndex } from "../../diagram/diagramZIndex";
import { askToAddToProject } from "./addToProjectStore";

export type Assignees = ReturnType<typeof useAssigneeOptions>;
export type Person = Pick<UserProps, "userId" | "userName">;

/** The line between the project's members and the rest, above the first of the rest. */
export const firstOutsideSx = (isFirst: boolean) =>
    isFirst ? { borderTop: "1px solid", borderTopColor: g.border.default } : undefined;

/**
 * `pick(person, assign)`: somebody in the project is assigned at once. Somebody outside it
 * asks first, and `assign` runs only on a yes.
 */
export const useHostZIndex = (hostZIndex?: number): number | undefined => {
    const diagram = useDiagramZIndex();
    // The context's default means "not in a diagram": the dialog keeps its own layer.
    return hostZIndex ?? (diagram === DIAGRAM_DEFAULT_Z_INDEX ? undefined : diagram);
};

export const useAssignOrAsk = (
    assignees: Pick<Assignees, "people" | "isOutside">,
    projectId: number | null | undefined,
    fieldZIndex?: number
) => {
    const hostZIndex = useHostZIndex(fieldZIndex);
    // The answer comes later: run what would assign NOW, not what would have at the pick.
    const latest = useLatestRef({ assignees, projectId, hostZIndex });
    return useCallback(
        <T extends Person>(person: T | null, assign: (person: T | null) => void) => {
            const { assignees, projectId, hostZIndex } = latest.current;
            const { people, isOutside } = assignees;
            if (!person || !people || projectId == null || !isOutside(person.userId)) {
                assign(person);
                return;
            }
            askToAddToProject({
                projectId,
                projectName: people.name,
                person: { userId: person.userId, userName: person.userName },
                mayAdd: people.mayAdd,
                assign: () => assign(person),
                hostZIndex,
            });
        },
        [latest]
    );
};
