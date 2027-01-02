import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

/** `/workspace/tasks/project/<id>?new=task` opens the new-task form in that project (MIP-4355). */
export const NEW_PARAM = "new";

export const useNewTaskFromLink = ({
    isActiveRoute,
    pathname,
    currentProjectId,
    openNewTask,
}: {
    isActiveRoute: boolean;
    pathname: string;
    currentProjectId: number | undefined;
    openNewTask: () => void;
}) => {
    const [search, setSearch] = useSearchParams();
    const asked = search.get(NEW_PARAM) === "task";
    const linked = Number(pathname.match(/\/tasks\/project\/(\d+)/)?.[1]);
    // Kept apart from the address, which the app rewrites while the project loads.
    const waitingFor = useRef<number | null>(null);
    if (isActiveRoute && asked && linked) waitingFor.current = linked;

    useEffect(() => {
        // The form takes the open project when it appears, so it waits for the linked one.
        if (!isActiveRoute || !currentProjectId || waitingFor.current !== currentProjectId) return;
        waitingFor.current = null;
        openNewTask();
        if (asked) {
            setSearch(
                (before) => {
                    before.delete(NEW_PARAM);
                    return before;
                },
                { replace: true }
            );
        }
    }, [isActiveRoute, currentProjectId, asked, openNewTask, setSearch]);
};
