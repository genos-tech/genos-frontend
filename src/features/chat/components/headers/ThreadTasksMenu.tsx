import AddRoundedIcon from "@mui/icons-material/AddRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import { Box, Dropdown, MenuButton } from "@mui/joy";

import { MenuRow, MenuSurface } from "../../../../components/ui/MoreMenu";
import { fmt, getDocumentDirection, useTranslation } from "../../../../i18n";
import { focusRing, g, type } from "../../../../theme/tokens";
import { TaskProps } from "../../../../types/tasks";
import { TaskLine } from "../../../tasks/components/TaskLine";

type ThreadTasksMenuProps = {
    tasks: TaskProps[];
    onOpenTask: (task: TaskProps) => void;
    /** Left out where a task cannot be made (a preview dialog). */
    onCreateTask?: () => void;
    /** The list was opened: a status may have changed since it was read. */
    onShow?: () => void;
    /** Phone width: the count alone. */
    compact?: boolean;
    zIndex?: number;
};

/** The thread header's one button for several tasks: "3 tasks · 1 closed", with the list. */
export const ThreadTasksMenu = ({
    tasks,
    onOpenTask,
    onCreateTask,
    onShow,
    compact = false,
    zIndex,
}: ThreadTasksMenuProps) => {
    const { t } = useTranslation();
    // Popper knows left and right only: the list opens over the thread, not over the pane next to it.
    const rtl = getDocumentDirection() === "rtl";
    const closed = tasks.filter((task) => task.status?.status === "Closed").length;
    return (
        <Dropdown onOpenChange={(_event, open) => open && onShow?.()}>
            <MenuButton
                data-testid="thread-tasks-button"
                sx={{
                    ...type("body-xs"),
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    flexShrink: 0,
                    minHeight: 0,
                    height: g.control.md,
                    paddingInline: "10px 6px",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    color: g.text.primary,
                    background: g.surface.default,
                    border: `1px solid ${g.border.default}`,
                    borderRadius: g.radius.md,
                    transition: `background ${g.motion.fast} ${g.ease}`,
                    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                    "&:hover": { background: g.hover },
                    "&[aria-expanded='true']": { background: g.active },
                    "&:focus-visible": focusRing,
                }}
            >
                {fmt(t.chat.headers.threadTasks, { count: tasks.length })}
                {closed > 0 && !compact ? (
                    <Box component="span" sx={{ color: g.text.secondary, fontWeight: 400 }}>
                        {`· ${fmt(t.chat.headers.threadTasksClosed, { count: closed })}`}
                    </Box>
                ) : null}
                <KeyboardArrowDownRoundedIcon
                    sx={{ fontSize: 16, color: g.text.tertiary }}
                    aria-hidden
                />
            </MenuButton>
            <MenuSurface
                aria-label={t.chat.headers.threadTasksAria}
                placement={compact !== rtl ? "bottom-end" : "bottom-start"}
                zIndex={zIndex}
                sx={{
                    width: "min(440px, calc(100vw - 24px))",
                    maxHeight: "min(420px, 70vh)",
                }}
            >
                {tasks.map((task) => (
                    <MenuRow key={task.id} onClick={() => onOpenTask(task)}>
                        <TaskLine task={task} />
                    </MenuRow>
                ))}
                {onCreateTask && (
                    // Stays in sight below a long list.
                    <Box
                        role="presentation"
                        sx={{
                            position: "sticky",
                            bottom: "calc(-1 * var(--List-padding))",
                            mt: "4px",
                            py: "4px",
                            background: g.surface.raised,
                            borderTop: `1px solid ${g.border.subtle}`,
                        }}
                    >
                        <MenuRow icon={<AddRoundedIcon />} onClick={onCreateTask}>
                            {t.chat.headers.threadTasksCreate}
                        </MenuRow>
                    </Box>
                )}
            </MenuSurface>
        </Dropdown>
    );
};
