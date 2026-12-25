import { ReactNode, useMemo } from "react";
import AlarmRoundedIcon from "@mui/icons-material/AlarmRounded";
import AlternateEmailRoundedIcon from "@mui/icons-material/AlternateEmailRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import ForumRoundedIcon from "@mui/icons-material/ForumRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import MoveToInboxRoundedIcon from "@mui/icons-material/MoveToInboxRounded";
import OutboxRoundedIcon from "@mui/icons-material/OutboxRounded";
import PersonAddAlt1RoundedIcon from "@mui/icons-material/PersonAddAlt1Rounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import WbSunnyOutlinedIcon from "@mui/icons-material/WbSunnyOutlined";
import { Box, Button, IconButton, Typography } from "@mui/joy";

import { visuallyHidden } from "../../components/ui/a11y/visuallyHidden";
import { AppTooltip } from "../../components/ui/AppTooltip";
import { EmptyState } from "../../components/ui/feedback/EmptyState";
import { SkeletonRows } from "../../components/ui/feedback/Skeleton";
import { useHashMentionData } from "../../context/HashMentionDataContext";
import { fmt, useTranslation } from "../../i18n";
import { withTasks } from "../../i18n/sections/tasks";
import type { FullMessages } from "../../i18n/types";
import { requestAppNavigate } from "../../services/appNavigate";
import { focusRing, g } from "../../theme/tokens";
import { formatAgentWhen } from "../tasks/components/dashboard/agentActivity/agentActivityLinks";
import type { QuickStatus } from "../tasks/quickStatus/useQuickStatusChange";
import { projectAvatarSrcMap } from "../tasks/utils/projectAvatar";
import {
    BriefingMention,
    BriefingTask,
    BriefingToday,
    changeHref,
    mentionHref,
    taskHref,
} from "./briefingToday";
import { changeLine, reasonLine } from "./briefingWords";
import { ROW_MIN_HEIGHT, rowDivider } from "./rowDivider";
import { SECTIONS_GRID_SX } from "./sectionStyles";
import { TodayAction } from "./todayActions";
import { TodaySection } from "./TodaySection";
import { TodaySkeleton } from "./TodaySkeleton";
import { TodaySummary } from "./TodaySummary";
import { TodayTaskRow } from "./TodayTaskRow";
import { BriefingTodayView } from "./useBriefingToday";

/** "Look at these first" while it is on its way: as many rows as it has at most, at their height. */
const WAITING_ROWS = 3;
const WAITING_ROWS_SX = {
    listStyle: "none",
    "& [data-skeleton] > *": { minHeight: ROW_MIN_HEIGHT, borderBottom: "1px solid transparent" },
    "& [data-skeleton] > *:not(:last-child)": { borderBottomColor: g.border.subtle },
    "& [data-skeleton] > *:last-child": { borderBottom: 0 },
    // The theme's own placeholder fill is the card's colour in dark: the card looked empty.
    "& .MuiSkeleton-root::before": { background: g.border.default },
} as const;

type Props = {
    /** Page only: "Mark done" / "Move to tomorrow" on the member's own rows (MIP-1992). */
    onAction?: (task: BriefingTask, action: TodayAction) => void;
    onStatus?: (task: BriefingTask, next: QuickStatus, statusName: string, source: object) => void;
    view: BriefingTodayView;
    /** Page only: one more block under the day's summary (the "Your agents today" card, MIP-2004). */
    extra?: ReactNode;
};

type RowProps = {
    href: string | null;
    /** What kind of thing the row is, where a task row has its status icon. */
    glyph: ReactNode;
    /** The glyph's colour. */
    glyphColor?: string;
    primary: ReactNode;
    secondary?: ReactNode;
    meta?: ReactNode;
    onOpen: (href: string) => void;
    noLink: string;
};

/** One row, one click. A row the answer could not name a path for is plain text, not a dead link. */
const Row = ({
    href,
    glyph,
    glyphColor = g.text.secondary,
    primary,
    secondary,
    meta,
    onOpen,
    noLink,
}: RowProps) => {
    const body = (
        <>
            <Box
                aria-hidden="true"
                component="span"
                sx={{
                    display: "inline-flex",
                    flexShrink: 0,
                    justifyContent: "center",
                    // A task row's status icon sits on its first line, so this one does too.
                    alignSelf: "flex-start",
                    mt: 1,
                    width: 16,
                    color: glyphColor,
                    "& svg": { fontSize: 16 },
                }}
            >
                {glyph}
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography
                    level="body-sm"
                    sx={{
                        color: g.text.primary,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}
                >
                    {primary}
                </Typography>
                {secondary ? (
                    <Typography
                        level="body-xs"
                        sx={{
                            color: g.text.secondary,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {secondary}
                    </Typography>
                ) : null}
            </Box>
            {meta ? (
                <Typography level="body-xs" sx={{ color: g.text.secondary, flexShrink: 0 }}>
                    {meta}
                </Typography>
            ) : null}
        </>
    );
    const sx = {
        display: "flex",
        alignItems: "center",
        gap: 1,
        minWidth: 0,
        width: "100%",
        textAlign: "start",
        px: 1.25,
        py: 0.75,
        minHeight: ROW_MIN_HEIGHT,
        border: 0,
        background: "transparent",
        borderRadius: g.radius.sm,
        font: "inherit",
    } as const;
    if (!href) {
        return (
            <Box component="li" sx={{ listStyle: "none", ...rowDivider }}>
                <Box sx={sx} title={noLink}>
                    {body}
                </Box>
            </Box>
        );
    }
    return (
        <Box component="li" sx={{ listStyle: "none", ...rowDivider }}>
            <Box
                component="button"
                type="button"
                sx={{
                    ...sx,
                    cursor: "pointer",
                    "&:hover": { background: g.hover },
                    "&:focus-visible": focusRing,
                }}
                onClick={() => onOpen(href)}
            >
                {body}
            </Box>
        </Box>
    );
};

/** Delegated and suggested rows come without a project name: the loaded project list has it. */
const withProjectName = (
    task: BriefingTask,
    projects: { projectId: number; projectName: string }[]
) =>
    task.projectName || task.projectId == null
        ? task
        : {
              ...task,
              projectName:
                  projects.find((p) => p.projectId === task.projectId)?.projectName ?? null,
          };

type TodayCopy = FullMessages["tasks"]["dashboard"]["today"];

const mentionWhere = (m: BriefingMention, a: TodayCopy): string => {
    if (m.source === "chat") return m.chatTitle || a.mentionChat;
    if (m.source === "note") return m.title || a.mentionNote;
    return [m.displayId, m.title].filter(Boolean).join(" ");
};

const total = (d: BriefingToday): number =>
    d.overdueCount +
    d.dueTodayCount +
    d.requests.length +
    d.mentions.length +
    d.changed.total +
    d.blocked.length +
    d.delegatedTotal;

export const TodayBriefing = ({ view, onAction, onStatus, extra }: Props) => {
    const { t, locale } = useTranslation(withTasks);
    const a = t.tasks.dashboard.today;
    const open = (href: string) => requestAppNavigate(href);
    const { allChats, projects } = useHashMentionData();
    const avatars = useMemo(() => projectAvatarSrcMap(allChats), [allChats]);

    const header = (
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, minWidth: 0 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography component="h2" level="h4" sx={{ m: 0 }}>
                    {a.heading}
                </Typography>
                <Typography level="body-sm" sx={{ color: g.text.secondary }}>
                    {view.since
                        ? fmt(a.since, { time: formatAgentWhen(view.since, locale) })
                        : a.sinceFirst}
                </Typography>
            </Box>
            <AppTooltip title={view.updating ? a.states.updating : a.refresh}>
                <IconButton
                    aria-label={a.refresh}
                    // Also the sign that a newer answer is on its way (MIP-3884).
                    loading={view.updating}
                    size="sm"
                    sx={{ minWidth: 44, minHeight: 44 }}
                    variant="plain"
                    onClick={view.refresh}
                >
                    <RefreshRoundedIcon />
                </IconButton>
            </AppTooltip>
            <Box aria-live="polite" data-testid="today-updating-words" sx={visuallyHidden}>
                {view.updating ? a.states.updating : ""}
            </Box>
        </Box>
    );

    let body: ReactNode;
    if (view.status === "loading" && !view.data) {
        body = <TodaySkeleton label={a.states.loading} />;
    } else if (view.status === "unavailable") {
        body = <EmptyState size="sm" title={a.states.unavailable} />;
    } else if (!view.data) {
        body = (
            <EmptyState
                action={{ label: a.states.retry, onClick: view.refresh }}
                size="sm"
                title={a.states.error}
            />
        );
    } else {
        const d = view.data;
        const waitingCount = d.requests.length + d.mentions.length;
        const blockedBy = new Map(d.blocked.map((b) => [b.taskId, b.waitingFor]));
        // Actions only where the task is the member's own to finish: due and "look at these
        // first". Delegated rows belong to someone else.
        const taskRow = (
            task: BriefingTask,
            context?: ReactNode,
            actions: false | "leaves" | "stays" = false,
            // The answer the row is from: a list kept while the new one loads has its own.
            from: BriefingToday["window"] = d.window
        ) => (
            <TodayTaskRow
                key={task.taskId}
                blockedBy={blockedBy.get(task.taskId)}
                context={context}
                copy={a}
                href={taskHref(task)}
                keepsOnTomorrow={actions === "stays"}
                projectAvatarSrc={task.projectId != null ? avatars.get(task.projectId) : undefined}
                source={from}
                task={withProjectName(task, projects)}
                onAction={actions && onAction ? (act) => onAction(task, act) : undefined}
                onOpen={open}
                onStatus={
                    actions && onStatus
                        ? (next, statusName) => onStatus(task, next, statusName, from)
                        : undefined
                }
            />
        );
        const groupLabel = (text: string, count: number, color: string) => (
            <Box component="li" sx={{ listStyle: "none", px: 1.25, pt: 0.75 }}>
                <Typography level="body-xs" sx={{ color, fontWeight: 600 }}>
                    {text} · {count}
                </Typography>
            </Box>
        );
        const anchors = {
            overdue: "today-due",
            dueToday: "today-due",
            waiting: "today-waiting",
            changed: "today-changed",
        };
        // One list, in the order the day is read: what is due, what to look at, what waits on the
        // member, what changed, what the member waits on, what was handed to others.
        const sections: ReactNode[] = [];
        if (d.overdueCount + d.dueTodayCount > 0) {
            sections.push(
                <TodaySection
                    key="due"
                    count={d.overdueCount + d.dueTodayCount}
                    hue={d.overdueCount > 0 ? "danger" : "warning"}
                    icon={AlarmRoundedIcon}
                    id="today-due"
                    title={a.sections.due}
                >
                    {d.overdue.length > 0 ? (
                        <>
                            {groupLabel(a.tiles.overdue, d.overdueCount, g.danger.text)}
                            {d.overdue.map((task) => taskRow(task, undefined, "leaves"))}
                        </>
                    ) : null}
                    {d.dueToday.length > 0 ? (
                        <>
                            {groupLabel(a.dueToday, d.dueTodayCount, g.warning.text)}
                            {d.dueToday.map((task) => taskRow(task, undefined, "leaves"))}
                        </>
                    ) : null}
                </TodaySection>
            );
        }
        // Asked for after the rest (MIP-3854): its card holds the place while it is on its way.
        const nextFailed = view.suggestedFailed === true;
        const nextWaiting =
            d.suggestedNextLater === true && !nextFailed && view.status !== "error";
        if (d.suggestedNext.length > 0 || nextWaiting || nextFailed) {
            sections.push(
                <TodaySection
                    key="next"
                    count={d.suggestedNext.length > 0 ? d.suggestedNext.length : undefined}
                    hue="accent"
                    icon={AutoAwesomeRoundedIcon}
                    title={a.sections.next}
                >
                    {nextWaiting ? (
                        <Box component="li" sx={WAITING_ROWS_SX}>
                            <SkeletonRows count={WAITING_ROWS} twoLines />
                        </Box>
                    ) : null}
                    {d.suggestedNext.map((task) =>
                        taskRow(
                            task,
                            reasonLine(task, a, locale),
                            "stays",
                            d.suggestedSource ?? d.window
                        )
                    )}
                    {nextFailed ? (
                        <Box component="li" sx={{ listStyle: "none", px: 1.25, py: 0.75 }}>
                            <Box
                                role="alert"
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                    gap: 1,
                                }}
                            >
                                <Typography level="body-sm" sx={{ color: g.danger.text }}>
                                    {a.states.nextError}
                                </Typography>
                                <Button
                                    size="sm"
                                    sx={{ minHeight: 44 }}
                                    variant="outlined"
                                    onClick={view.refresh}
                                >
                                    {a.states.retry}
                                </Button>
                            </Box>
                        </Box>
                    ) : null}
                </TodaySection>
            );
        }
        if (waitingCount > 0) {
            sections.push(
                <TodaySection
                    key="waiting"
                    count={waitingCount}
                    hue="info"
                    icon={MoveToInboxRoundedIcon}
                    id="today-waiting"
                    title={a.sections.waiting}
                >
                    {d.requests.map((r) => (
                        <Row
                            key={`r${r.itemId}`}
                            glyph={<PersonAddAlt1RoundedIcon />}
                            glyphColor={g.info.text}
                            href={null}
                            meta={r.at ? formatAgentWhen(r.at, locale) : ""}
                            noLink={a.noLink}
                            primary={`${a.request}: ${r.text ?? r.type ?? ""}`}
                            secondary={r.from}
                            onOpen={open}
                        />
                    ))}
                    {d.mentions.map((m, i) => (
                        <Row
                            key={`m${i}${m.at}`}
                            glyph={<AlternateEmailRoundedIcon />}
                            glyphColor={g.info.text}
                            href={mentionHref(m)}
                            meta={formatAgentWhen(m.at, locale)}
                            noLink={a.noLink}
                            primary={fmt(a.mentionIn, { where: mentionWhere(m, a) })}
                            secondary={[m.from ?? m.by, m.text].filter(Boolean).join(": ")}
                            onOpen={open}
                        />
                    ))}
                </TodaySection>
            );
        }
        if (d.changed.total > 0) {
            sections.push(
                <TodaySection
                    key="changed"
                    count={d.changed.total}
                    icon={HistoryRoundedIcon}
                    id="today-changed"
                    title={a.sections.changed}
                >
                    {d.changed.items.map((c, i) => {
                        const line = `${changeLine(c, a)} · ${formatAgentWhen(c.latestAt, locale)}`;
                        // A changed task is a task: same row as every other section (MIP-2095).
                        // Notes and chat threads are not tasks and keep the plain row.
                        if (c.type === "task" && c.taskId != null) {
                            return taskRow(
                                {
                                    taskId: c.taskId,
                                    displayId: c.displayId ?? "",
                                    title: c.title ?? "",
                                    status: c.status,
                                    projectId: c.projectId,
                                    projectName: c.project,
                                },
                                line
                            );
                        }
                        return (
                            <Row
                                key={`c${i}${c.latestAt}`}
                                href={changeHref(c)}
                                meta={formatAgentWhen(c.latestAt, locale)}
                                noLink={a.noLink}
                                primary={[c.displayId, c.title].filter(Boolean).join(" ")}
                                secondary={changeLine(c, a)}
                                glyph={
                                    c.type === "note" ? (
                                        <DescriptionRoundedIcon />
                                    ) : (
                                        <ForumRoundedIcon />
                                    )
                                }
                                onOpen={open}
                            />
                        );
                    })}
                </TodaySection>
            );
        }
        if (d.blocked.length > 0) {
            sections.push(
                <TodaySection
                    key="blocked"
                    count={d.blocked.length}
                    court="others"
                    icon={HourglassTopRoundedIcon}
                    title={a.sections.blocked}
                >
                    {d.blocked.map((b) =>
                        taskRow(
                            { ...b, taskId: b.taskId, status: "Blocked" },
                            b.waitingFor.map((w) => w.title).join(" · ")
                        )
                    )}
                </TodaySection>
            );
        }
        if (d.delegatedTotal > 0) {
            sections.push(
                <TodaySection
                    key="delegated"
                    count={d.delegatedTotal}
                    court="others"
                    icon={OutboxRoundedIcon}
                    title={a.sections.delegated}
                >
                    {d.delegated.map((task) => taskRow(task))}
                </TodaySection>
            );
        }
        const quiet = total(d) === 0;
        body = (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                {view.status === "error" ? (
                    <Box
                        role="alert"
                        sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}
                    >
                        <Typography level="body-sm" sx={{ color: g.danger.text }}>
                            {view.loadedAt
                                ? fmt(a.states.stale, {
                                      time: formatAgentWhen(
                                          new Date(view.loadedAt).toISOString(),
                                          locale
                                      ),
                                  })
                                : a.states.error}
                        </Typography>
                        <Button
                            size="sm"
                            sx={{ minHeight: 44 }}
                            variant="outlined"
                            onClick={view.refresh}
                        >
                            {a.states.retry}
                        </Button>
                    </Box>
                ) : null}
                <TodaySummary anchors={anchors} copy={a} data={d} />
                {extra}
                {quiet ? (
                    <EmptyState
                        icon={<WbSunnyOutlinedIcon />}
                        size="sm"
                        title={a.empty.title}
                        body={[
                            a.empty.body,
                            d.doneToday && d.doneToday.count > 0
                                ? fmt(a.empty.doneToday, { n: d.doneToday.count })
                                : "",
                        ]
                            .filter(Boolean)
                            .join(" ")}
                    />
                ) : null}
                {sections.length > 0 ? (
                    <Box data-testid="today-sections" sx={SECTIONS_GRID_SX}>
                        {sections}
                    </Box>
                ) : null}
            </Box>
        );
    }

    return (
        <Box
            data-testid="today-page"
            sx={{ display: "flex", flexDirection: "column", gap: 1.5, minWidth: 0 }}
        >
            {header}
            {body}
        </Box>
    );
};
