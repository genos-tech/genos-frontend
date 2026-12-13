import { toast } from "../../../../../components/ui/feedback/toastStore";
import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import type { TaskTableProps } from "../../../../../types/tasks";
import { NodeDateEditor } from "../../components/nodeParts";
import type { EditableFields } from "../../types";

/**
 * A task's two dates, for the phone, where a dot is tapped and not dragged (MIP-3227). Only what
 * changed is saved, with one Undo. A start after the due date stops at it, as the handle does.
 */
export const DateEditorFor = ({
    taskId,
    row,
    save,
    zIndex,
    onClose,
}: {
    taskId: number;
    row: Pick<TaskTableProps, "startDate" | "dueDate"> | undefined;
    save: (taskId: number, patch: EditableFields) => Promise<boolean>;
    zIndex: number;
    onClose: () => void;
}) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const startDate = row?.startDate?.slice(0, 10) ?? null;
    const dueDate = row?.dueDate?.slice(0, 10) ?? null;
    return (
        <NodeDateEditor
            dueDate={dueDate}
            startDate={startDate}
            zIndex={zIndex}
            onClose={onClose}
            onSave={(next) => {
                onClose();
                const start =
                    next.startDate && next.dueDate && next.startDate > next.dueDate
                        ? next.dueDate
                        : next.startDate;
                const patch: EditableFields = {};
                const before: EditableFields = {};
                if (start !== startDate) {
                    patch.startDate = start;
                    before.startDate = startDate;
                }
                if (next.dueDate !== dueDate) {
                    patch.dueDate = next.dueDate;
                    before.dueDate = dueDate;
                }
                if (Object.keys(patch).length === 0) return;
                void save(taskId, patch).then((ok) => {
                    if (ok)
                        toast.undoable(text.datesSaved, () => void save(taskId, before), {
                            id: `line-map-dates-${taskId}`,
                        });
                });
            }}
        />
    );
};
