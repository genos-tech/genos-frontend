import { useProjectStatuses } from "../../../hooks/tasks/useProjectStatuses";
import { useTranslation } from "../../../i18n";
import { TableStatusSelect } from "../components/statuses/TableStatusSelect";
import { statusRowName } from "../utils/projectStatus";
import { taskMetaLabel } from "../utils/taskMeta";
import type { QuickStatus } from "./useQuickStatusChange";

/** The task table's status list, answering with the pick and what the project calls it. */
export const QuickStatusPicker = ({
    projectId,
    status,
    customStatusId,
    onPick,
    onClose,
}: {
    projectId: number;
    status: string;
    customStatusId: number | null;
    onPick: (next: QuickStatus, statusName: string) => void;
    onClose: () => void;
}) => {
    const { t } = useTranslation();
    const { statuses } = useProjectStatuses(projectId, customStatusId);
    return (
        <TableStatusSelect
            customStatusId={customStatusId}
            projectId={projectId}
            status={status}
            hideDeleted
            onClose={onClose}
            onPick={(category, statusId) => {
                const row = statuses.find((r) => r.statusId === statusId);
                onPick(
                    { category, customStatusId: statusId ?? null },
                    row
                        ? statusRowName(row, t.tasks)
                        : taskMetaLabel(category, t.tasks.filters) || category
                );
            }}
        />
    );
};
