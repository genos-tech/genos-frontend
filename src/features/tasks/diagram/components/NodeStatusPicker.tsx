import { SyntheticEvent, useEffect, useRef, useState } from "react";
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

type PickerProps = {
    task: TaskTableProps;
    popupZIndex: number;
    onChange: (patch: EditableFields) => unknown;
    onDelete?: () => unknown;
    /** On the canvas, where the card is the only Tab stop (MIP-1830). */
    outOfTabOrder?: boolean;
};

// `nodrag nopan nowheel` stops React Flow grabbing the gesture before the button can handle
// it. Stopping pointerdown/mousedown is belt-and-suspenders because RF listens to pointer
// events too.
const TRIGGER_PROPS = {
    className: "nodrag nopan nowheel",
    onPointerDown: (e: SyntheticEvent) => e.stopPropagation(),
    onMouseDown: (e: SyntheticEvent) => e.stopPropagation(),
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
} as const;

/* The 19px label is a 44px-tall tap on a touch screen: the area is on this wrapper because the
   button around it is a bare `button` slot, which drops `sx`. */
const TriggerLabel = ({ task }: { task: TaskTableProps }) => (
    <Box component="span" sx={{ display: "inline-flex", ...invisibleHitAreaSx("&") }}>
        <StatusLabel
            customStatusId={task.customStatusId}
            projectId={task.projectId}
            status={task.status}
        />
    </Box>
);

/**
 * The status of a card as a dropdown trigger, so a card's status can be moved (Open → WIP → Closed)
 * without opening the preview. Shared by the task card and the milestone card of a milestone graph
 * (MIP-3035).
 *
 * It offers the project's own statuses, as the table's picker does ("Ready" is Open), and the six
 * system ones for a project that has set up none. A pick of one of the project's statuses carries
 * its id. `onDelete` is the Undo path for "Deleted" (MIP-1303): without it the menu has no Deleted
 * row, which is right for a milestone.
 *
 * Until it is first used it is a plain button: the dropdown and its menu are a third of what a
 * card costs to draw, and a graph has hundreds of cards (MIP-3191).
 */
export const NodeStatusPicker = (props: PickerProps) => {
    const [used, setUsed] = useState(false);
    if (used) return <StatusDropdown {...props} />;
    return (
        <button
            {...TRIGGER_PROPS}
            aria-expanded="false"
            aria-haspopup="menu"
            tabIndex={props.outOfTabOrder ? -1 : 0}
            type="button"
            onClick={() => setUsed(true)}
            onKeyDown={(e) => {
                if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                e.preventDefault();
                setUsed(true);
            }}
        >
            <TriggerLabel task={props.task} />
        </button>
    );
};

/** The dropdown itself, mounted by the first press. */
const StatusDropdown = ({ task, popupZIndex, onChange, onDelete, outOfTabOrder }: PickerProps) => {
    const [open, setOpen] = useState(false);
    // Joy moves focus into a menu only when its own button opened it (Escape would otherwise
    // close the graph around the menu), so the first press is passed on to the new button.
    const buttonRef = useRef<HTMLButtonElement>(null);
    const pressed = useRef(false);
    useEffect(() => {
        if (pressed.current) return;
        pressed.current = true;
        buttonRef.current?.click();
    }, []);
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
                ref={buttonRef}
                slots={{ root: "button" }}
                slotProps={{
                    root: { ...TRIGGER_PROPS, ...(outOfTabOrder ? { tabIndex: -1 } : null) },
                }}
            >
                <TriggerLabel task={task} />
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
