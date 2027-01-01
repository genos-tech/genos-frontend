import { useState, useSyncExternalStore } from "react";
import { Button } from "@mui/joy";
import { Socket } from "socket.io-client";

import { ConfirmDialog } from "../../../../components/ui/modal/ConfirmDialog";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useOptionalAccessToken } from "../../../../context/authState";
import { noteAddedToProject, readIsInProject } from "../../../../hooks/tasks/useProjectPeople";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { addMembersToProjectWithNotice } from "../../../../services/addMembersWithNotice";
import { UserProps } from "../../../../types/admin";
import {
    addToProjectRequest,
    askToAddToProject,
    subscribeAddToProject,
} from "./addToProjectStore";

/**
 * The dialog behind picking an assignee who is not in the project (MIP-4177). Mounted once, at
 * the app's root: a table cell that asked may be gone by the time of the answer.
 */
export const AddToProjectHost = ({
    myself,
    socket,
}: {
    myself: UserProps;
    socket: Socket | null;
}) => {
    const { t } = useTranslation(withTasks);
    const accessToken = useOptionalAccessToken();
    const request = useSyncExternalStore(subscribeAddToProject, addToProjectRequest);
    const [busy, setBusy] = useState(false);
    if (!request) return null;

    const { person, projectId, projectName, mayAdd, assign, hostZIndex } = request;
    const words = t.tasks.outsider;
    const values = { name: person.userName, project: projectName };
    const close = () => askToAddToProject(null);

    if (!mayAdd) {
        return (
            <ModalFrame
                closable={false}
                description={words.cannotAddBody}
                fullScreenOnMobile={false}
                hostZIndex={hostZIndex}
                size="sm"
                title={fmt(words.cannotAddTitle, values)}
                actions={
                    <Button size="md" autoFocus onClick={close}>
                        {words.ok}
                    </Button>
                }
                open
                onClose={close}
            />
        );
    }

    const add = async () => {
        setBusy(true);
        try {
            const { failedIds } = await addMembersToProjectWithNotice({
                accessToken,
                myself,
                projectId,
                projectName,
                memberIds: [person.userId],
                socket,
            });
            // "Refused" is also what an already-added person gets.
            if (
                failedIds.length > 0 &&
                !(await readIsInProject(projectId, myself, accessToken, person.userId))
            ) {
                throw new Error(words.addFailed);
            }
            noteAddedToProject(projectId, myself, person.userId);
            assign?.();
            close();
        } finally {
            setBusy(false);
        }
    };

    return (
        <ConfirmDialog
            busy={busy}
            cancelLabel={t.common.actions.cancel}
            confirmLabel={assign ? words.addAndAssign : words.add}
            description={words.addBody}
            hostZIndex={hostZIndex}
            title={fmt(assign ? words.addAndAssignTitle : words.addTitle, values)}
            open
            onClose={close}
            onConfirm={add}
        />
    );
};
