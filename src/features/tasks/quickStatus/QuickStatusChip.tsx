import { useRef, useState } from "react";
import ArrowDropDownRoundedIcon from "@mui/icons-material/ArrowDropDownRounded";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../theme/tokens";
import { StatusLabel } from "../components/meta/StatusLabel";
import { QuickStatusPicker } from "./QuickStatusPicker";
import { useChangeStatus, useQuickStatus } from "./useQuickStatusChange";

/** A row's status as a button that opens the status list (MIP-2757). */
export const QuickStatusChip = ({
    taskId,
    projectId,
    label,
    status,
    customStatusId,
}: {
    taskId: number;
    projectId: number;
    /** How the task is named in the button, the toasts. */
    label: string;
    status: string;
    customStatusId: number | null;
}) => {
    const { t } = useTranslation(withTasks);
    const loaded = { category: status, customStatusId };
    const quick = useQuickStatus(taskId, loaded);
    const change = useChangeStatus();
    const [editing, setEditing] = useState(false);
    const button = useRef<HTMLButtonElement | null>(null);
    const { category, customStatusId: custom } = quick.shown;

    const close = () => {
        setEditing(false);
        // The list is gone with the focus in it: put the keyboard back on the status.
        requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
    };

    if (quick.gone) {
        return (
            <Box component="span" sx={{ ...type("body-sm"), color: g.text.tertiary }}>
                {t.tasks.quickStatus.gone}
            </Box>
        );
    }
    if (editing) {
        return (
            <Box
                component="span"
                // Nothing in the picker opens the row or the card under it.
                onClick={(e) => e.stopPropagation()}
            >
                <QuickStatusPicker
                    customStatusId={custom}
                    projectId={projectId}
                    status={category}
                    onClose={close}
                    onPick={(next, statusName) =>
                        change({ taskId, projectId, next, loaded, label, statusName })
                    }
                />
            </Box>
        );
    }
    return (
        <Box
            ref={button}
            // Not `disabled`: focus must be able to stay here through the Undo window.
            aria-disabled={quick.waiting || undefined}
            aria-haspopup="listbox"
            aria-label={fmt(t.tasks.quickStatus.changeAria, { task: label })}
            component="button"
            type="button"
            sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.25,
                minHeight: { xs: 36, sm: 28 },
                px: 0.5,
                border: "1px solid transparent",
                borderColor: g.border.subtle,
                borderRadius: g.radius.sm,
                background: "transparent",
                font: "inherit",
                cursor: "pointer",
                "&:hover": { background: "var(--joy-palette-neutral-softBg)" },
                "&[aria-disabled]": { cursor: "default" },
                "&:focus-visible": focusRing,
            }}
            onClick={(e) => {
                e.stopPropagation();
                if (!quick.waiting) setEditing(true);
            }}
        >
            <StatusLabel customStatusId={custom} projectId={projectId} status={category} />
            <ArrowDropDownRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
        </Box>
    );
};
