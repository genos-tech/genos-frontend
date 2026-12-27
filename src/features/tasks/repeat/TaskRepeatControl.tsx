import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import PauseRoundedIcon from "@mui/icons-material/PauseRounded";
import RepeatRoundedIcon from "@mui/icons-material/RepeatRounded";
import { Box } from "@mui/joy";

import { PlainButton } from "../../../components/ui/PlainButton";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../theme/tokens";
import type { TaskProps, TaskRepeatProps } from "../../../types/tasks";
import { RepeatIconTip } from "./RepeatIconTip";
import { RepeatPanel } from "./RepeatPanel";
import { RepeatSurface } from "./RepeatSurface";
import { ruleWords } from "./repeatWords";
import { useTaskRepeatsOn } from "./taskRepeatSwitch";

type Props = {
    taskContent: TaskProps;
    setTaskContent: (task: TaskProps) => void;
    /** Outside the project a person sees the repeat and cannot change it. */
    readOnly: boolean;
    hostZIndex?: number;
    getToken: () => string | null | Promise<string | null>;
    openTask: (taskId: number) => void;
};

const TONES = {
    accent: { color: g.accent.text, background: g.accent.subtle },
    warning: { color: g.warning.text, background: g.warning.subtle },
    quiet: { color: g.text.secondary, background: g.hover },
    bare: { color: g.text.secondary, background: "none" },
} as const;

const chipSx = (tone: keyof typeof TONES) => ({
    ...type("body-sm"),
    ...TONES[tone],
    display: "inline-flex",
    alignItems: "center",
    gap: 0.75,
    minHeight: g.control.sm,
    maxWidth: "100%",
    px: 1,
    fontWeight: 500,
    borderRadius: g.radius.sm,
    "&:hover:is(button)":
        tone === "bare" ? { background: g.hover } : { filter: "brightness(0.97)" },
    "&:focus-visible": focusRing,
    "@media (pointer: coarse)": { minHeight: 36 },
});

/** On its own line under the date, once there is something to say. The row it is in spaces its
 *  children with a margin; three `&` win over that rule. */
const OWN_LINE = {
    display: "flex",
    flexWrap: "wrap",
    gap: 1,
    flexBasis: "100%",
    minWidth: 0,
    "&&&": { m: 0, mt: 0.75 },
} as const;

/** The button before the task repeats: the icon alone, as a square. */
const ICON_ONLY = {
    justifyContent: "center",
    width: g.control.sm,
    px: 0,
    "@media (pointer: coarse)": { width: 36, minHeight: 36 },
} as const;

/**
 * Repeat, next to a task's due date (MIP-4106): a quiet button, or, once the task repeats, a line
 * under the date with its rule and the earlier tasks still open. Nothing at all while the
 * server's switch is off.
 */
export const TaskRepeatControl = (props: Props) =>
    useTaskRepeatsOn() ? <Control {...props} /> : null;

const Control = (props: Props) => {
    const { taskContent, setTaskContent, readOnly, hostZIndex, getToken, openTask } = props;
    const { t, locale } = useTranslation(withTasks);
    const s = t.tasks.repeat;
    const anchor = useRef<HTMLButtonElement | null>(null);
    const [openFor, setOpenFor] = useState<number | null>(null);
    const latest = useLatestRef({ taskContent, setTaskContent });

    const taskId = Number(taskContent.id);
    const open = openFor === taskId;
    // The keyboard goes on from the button, which may be another one by now (the chip).
    const wasOpen = useRef(false);
    useEffect(() => {
        if (wasOpen.current && !open) anchor.current?.focus({ preventScroll: true });
        wasOpen.current = open;
    }, [open]);

    const projectId = taskContent.project?.projectId;
    const repeat = taskContent.repeat ?? null;

    // Into the working copy, not marked as an edit: a save sends the task's own fields only.
    const onRepeat = useCallback(
        (next: TaskRepeatProps | null) => {
            const { taskContent: task, setTaskContent: set } = latest.current;
            if (Number(task.id) !== taskId) return;
            if (JSON.stringify(task.repeat ?? null) === JSON.stringify(next)) return;
            set({ ...task, repeat: next });
        },
        [latest, taskId]
    );

    if (!taskId || taskId < 0 || projectId == null) return null;
    if (!repeat && readOnly) return null;

    /** `name` is for a screen reader where the words alone do not say what they are about. */
    const opener = (tone: keyof typeof TONES, icon: ReactNode, words: string, name?: string) =>
        readOnly ? (
            <Box component="span" sx={chipSx(tone)}>
                {icon}
                {words}
            </Box>
        ) : (
            <PlainButton
                ref={anchor}
                aria-expanded={open}
                aria-haspopup="dialog"
                aria-label={name}
                sx={chipSx(tone)}
                onClick={() => setOpenFor(taskId)}
            >
                {icon}
                {words}
            </PlainButton>
        );

    const earlier = repeat?.earlierOpen;
    const iconSx = { fontSize: 16, flexShrink: 0 };
    return (
        <Box sx={repeat ? OWN_LINE : { display: "inline-flex" }}>
            {!repeat ? (
                <RepeatIconTip label={s.button}>
                    <PlainButton
                        ref={anchor}
                        aria-expanded={open}
                        aria-haspopup="dialog"
                        aria-label={s.button}
                        sx={[chipSx("bare"), ICON_ONLY]}
                        onClick={() => setOpenFor(taskId)}
                    >
                        <RepeatRoundedIcon sx={{ fontSize: 18 }} />
                    </PlainButton>
                </RepeatIconTip>
            ) : repeat.state === "paused" ? (
                opener(
                    "quiet",
                    <PauseRoundedIcon sx={iconSx} />,
                    s.paused,
                    fmt(s.markPaused, { rule: s.title })
                )
            ) : (
                opener("accent", <RepeatRoundedIcon sx={iconSx} />, ruleWords(repeat, s, locale))
            )}
            {earlier && earlier.count > 0 && earlier.taskId != null && (
                <PlainButton sx={chipSx("warning")} onClick={() => openTask(earlier.taskId!)}>
                    {fmt(s.earlierOpen, { count: earlier.count })}
                </PlainButton>
            )}
            {open && (
                <RepeatSurface
                    anchor={anchor}
                    hostZIndex={hostZIndex}
                    label={s.title}
                    onClose={() => setOpenFor(null)}
                >
                    <RepeatPanel
                        dueDate={taskContent.dueDate ?? ""}
                        getToken={getToken}
                        projectId={projectId}
                        repeat={repeat}
                        taskId={taskId}
                        onClose={() => setOpenFor(null)}
                        onRepeat={onRepeat}
                    />
                </RepeatSurface>
            )}
        </Box>
    );
};
