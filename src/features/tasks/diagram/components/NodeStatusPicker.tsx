import { useState } from "react";
import { Box, Dropdown, MenuButton } from "@mui/joy";

import { MenuRow, MenuSurface } from "../../../../components/ui/MoreMenu";
import { invisibleHitAreaSx } from "../../../../components/ui/touchTargets";
import { useProjectStatuses } from "../../../../hooks/tasks/useProjectStatuses";
import { TaskTableProps } from "../../../../types/tasks";
import { StatusLabel } from "../../components/meta/StatusLabel";
import { STATUS_DELETED } from "../../meta/taskStatuses";
import { isDeletingStatus } from "../../utils/deletedStatus";
import { pickableStatuses, resolveStatusRow } from "../../utils/projectStatus";
import { statuses } from "../../utils/taskMeta";
import { EditableFields } from "../types";

/**
 * The status of a card as a dropdown trigger, so a card's status can be moved (Open → WIP → Closed)
 * without opening the preview. Shared by the task card and the milestone card of a milestone graph
 * (MIP-3035).
 *
 * It offers the project's own statuses, as the table's picker does ("Ready" is Open), and the six
 * system ones for a project that has set up none. A pick of one of the project's statuses carries
 * its id. `onDelete` is the Undo path for "Deleted" (MIP-1303): without it the menu has no Deleted
 * row, which is right for a milestone.
 */
export const NodeStatusPicker = ({
    task,
    popupZIndex,
    onChange,
    onDelete,
}: {
    task: TaskTableProps;
    popupZIndex: number;
    onChange: (patch: EditableFields) => unknown;
    onDelete?: () => unknown;
}) => {
    const [open, setOpen] = useState(false);
    const { statuses: projectRows } = useProjectStatuses(task.projectId, task.customStatusId);
    const currentRow = resolveStatusRow(projectRows, task.status, task.customStatusId);
    const systemStatuses = statuses.filter((s) => s.status !== STATUS_DELETED);
    const deletedStatus = onDelete ? statuses.find((s) => s.status === STATUS_DELETED) : undefined;
    const statusCodeOf = (category: string) => statuses.find((s) => s.status === category)?.code;
    const pickSystemStatus = (s: (typeof statuses)[number]) => {
        if (s.status === task.status || s.status == null) return;
        // "Deleted" is an Undo toast, not a status write (MIP-1303): the canvas hides the
        // card and sends the delete when the toast is gone.
        if (isDeletingStatus(s.status, task.status)) {
            void onDelete?.();
            return;
        }
        void onChange({ status: s.status, statusCode: s.code });
    };

    return (
        <Dropdown open={open} onOpenChange={(_, next) => setOpen(next)}>
            <MenuButton
                slots={{ root: "button" }}
                slotProps={{
                    root: {
                        // `nodrag nopan nowheel` stops React Flow grabbing the gesture before Joy's
                        // MenuButton can handle it. Stopping pointerdown/mousedown is belt-and-
                        // suspenders because RF listens to pointer events too.
                        className: "nodrag nopan nowheel",
                        onPointerDown: (e) => e.stopPropagation(),
                        onMouseDown: (e) => e.stopPropagation(),
                        style: {
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            cursor: "pointer",
                            borderRadius: "5px",
                            display: "inline-flex",
                            alignItems: "center",
                            minWidth: 0,
                        },
                    },
                }}
            >
                {/* The 19px label is a 44px-tall tap on a touch screen: the area is on this
                    wrapper because the button above is a bare `button` slot, which drops `sx`. */}
                <Box component="span" sx={{ display: "inline-flex", ...invisibleHitAreaSx("&") }}>
                    <StatusLabel
                        customStatusId={task.customStatusId}
                        projectId={task.projectId}
                        status={task.status}
                    />
                </Box>
            </MenuButton>
            {/* Escape closes the menu and stops there (MenuSurface keeps keys from reaching the
                graph dialog it is rendered in). */}
            <MenuSurface placement="bottom-start" zIndex={popupZIndex}>
                {projectRows.length > 0
                    ? pickableStatuses(projectRows, currentRow?.statusId).map((row) => (
                          <MenuRow
                              key={`st-${row.statusId}`}
                              selected={row.statusId === currentRow?.statusId}
                              onClick={() => {
                                  if (row.statusId === currentRow?.statusId) return;
                                  void onChange({
                                      status: row.category,
                                      statusCode: statusCodeOf(row.category),
                                      customStatusId: row.statusId,
                                  });
                              }}
                          >
                              <StatusLabel row={row} status={row.category} />
                          </MenuRow>
                      ))
                    : systemStatuses.map((s) => (
                          <MenuRow
                              key={s.status}
                              selected={s.status === task.status}
                              onClick={() => pickSystemStatus(s)}
                          >
                              <StatusLabel status={s.status} />
                          </MenuRow>
                      ))}
                {deletedStatus && (
                    <MenuRow
                        key={deletedStatus.status}
                        selected={false}
                        onClick={() => pickSystemStatus(deletedStatus)}
                    >
                        <StatusLabel status={deletedStatus.status} />
                    </MenuRow>
                )}
            </MenuSurface>
        </Dropdown>
    );
};
