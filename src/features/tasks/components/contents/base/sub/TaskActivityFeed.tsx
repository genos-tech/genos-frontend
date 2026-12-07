import {
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type ReactElement,
    type ReactNode,
} from "react";
import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import AssignmentIndRoundedIcon from "@mui/icons-material/AssignmentIndRounded";
import AttachFileRoundedIcon from "@mui/icons-material/AttachFileRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import CallSplitRoundedIcon from "@mui/icons-material/CallSplitRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import RestoreRoundedIcon from "@mui/icons-material/RestoreRounded";
import TimelineRoundedIcon from "@mui/icons-material/TimelineRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { Box, Chip, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { GitHubIcon } from "../../../../../../assets/GithubIcon";
import { AvatarWithStatus } from "../../../../../../components/ui/avatars/avatarWithStatus";
import { BaseAvatar } from "../../../../../../components/ui/avatars/BaseAvatar";
import { GenosAuthorAvatar } from "../../../../../../components/ui/avatars/GenosAuthor";
import { isGenosAuthor } from "../../../../../../components/ui/avatars/isGenosAuthor";
import { DataState } from "../../../../../../components/ui/feedback/DataState";
import { ViaChip } from "../../../../../../components/ui/misc/ViaChip";
import { ChatManagementState } from "../../../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation, type Locale } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import type { FullMessages } from "../../../../../../i18n/types";
import { focusRing, g } from "../../../../../../theme/tokens";
import { UserProps } from "../../../../../../types/admin";
import {
    keepsPreviousBody,
    TaskActivityProps,
    TaskCommentProps,
    TaskTableProps,
} from "../../../../../../types/tasks";
import { isPriorityName, isStatusName } from "../../../../meta/taskTone";
import { parseActivityRows } from "../../../../utils/activityDeepLink";
import {
    groupAgentSessions,
    statusReasonOf,
    type ActivityEntry,
} from "../../../../utils/agentSessionGroups";
import { formatRelativeAge } from "../../../../utils/relativeAge";
import { formatTaskDisplayId } from "../../../../utils/taskDisplayId";
import { effortLevels, priorities, statuses, taskMetaLabel } from "../../../../utils/taskMeta";
import { viaSourceOfRow } from "../../../../utils/viaSource";
import { PriorityIcon } from "../../../meta/PriorityIcon";
import { StatusLabel } from "../../../meta/StatusLabel";
import { ActivityStatusChip } from "../../../statuses/ActivityStatusChip";
import { EffortLabel } from "../../../table/cellEditors";
import { ChangeReadsMark } from "./ChangeReadsMark";
import { RestoreBodyControl } from "./RestoreBodyControl";

type ActivityMessages = FullMessages["tasks"]["activity"];

type TaskActivityFeedProps = {
    /** Pre-loaded audit rows. Owned + fetched by `TaskPreview` so this
     *  feed can come and go (JoyUI `TabPanel` unmounts hidden children
     *  by default) without losing data or refetching every time. */
    activities: TaskActivityProps[];
    /** True while the parent is fetching `activities`. Shown only as a
     *  silent gate against the empty state — we never render an
     *  intermediate spinner because the typical fetch is sub-100ms and
     *  a flicker would itself read as a "refresh". */
    isLoading: boolean;
    /** The load FAILED: with no rows to show, say so (and offer `onRetry`)
     *  instead of "No activity yet" (MIP-1276). Rows already loaded stay. */
    loadFailed: boolean;
    onRetry: () => void;
    /** Loaded tasks for the current project (the lightweight table
     *  shape — `id` + `displayId` are all this feed needs). Used as a
     *  best-effort fallback to render a parent-task reference with its
     *  display id ("PRF-123") on activity rows recorded before the
     *  backend started snapshotting `oldDisplayId` / `newDisplayId` into
     *  metadata. */
    allTasks: TaskTableProps[];
    /** The task these rows belong to. Needed only to put back a description an
     *  agent or API key rewrote (MIP-738): without it that button is not
     *  offered, never offered against a guessed task. */
    taskId?: number | null;
    /** The task's comments. Only read to show a status change's reason inline: the
     *  connector posts it as a "Status: A → B: why" comment (MIP-1997). Optional. */
    comments?: TaskCommentProps[];
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    useTEM: TeamManagementState;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
};

type ChipPalette = { background: string; color: string };

// Map a (fieldName, label) pair to the canonical swatch defined in
// `taskMeta.ts` so the chips here always match the colors users see in
// the rest of the task UI (status badges, the priority/effort selectors
// in the create form, etc.). Returns null for fields without a curated
// palette (assignee, due date, parent, …) — those fall back to a
// neutral chip via the `else` branch in `<ValueChip>`.
//
// The fieldName values come from the backend signal table:
//   - "status"        → statuses (Open / WIP / Pending / Closed / …)
//   - "priority"      → priorities (Minimal / Low / Normal / High / …)
//   - "effort_level"  → effortLevels (Minimal / Low / Moderate / High / …)
// See `_TRACKED_TASK_FIELDS` in `backend_django/origin/signals/task_signals.py`.
const paletteFor = (
    fieldName: string | null | undefined,
    label: string | null | undefined
): ChipPalette | null => {
    if (!fieldName || !label) return null;
    const normalized = String(label).toLowerCase();

    const pickPalette = (
        color: string | null | undefined,
        textColor: string | null | undefined
    ): ChipPalette | null => (color ? { background: color, color: textColor || "#fff" } : null);

    switch (fieldName) {
        case "status": {
            const found = statuses.find((s) => s.status?.toLowerCase() === normalized);
            return found ? pickPalette(found.color, found.textColor) : null;
        }
        case "priority": {
            const found = priorities.find((p) => p.priority?.toLowerCase() === normalized);
            return found ? pickPalette(found.color, found.textColor) : null;
        }
        case "effort_level": {
            const found = effortLevels.find((e) => e.level?.toLowerCase() === normalized);
            return found ? pickPalette(found.color, found.textColor) : null;
        }
        default:
            return null;
    }
};

// Per-action icon. New action types fall back to a neutral history
// icon so a backend-only addition doesn't blank the row.
const actionIcon = (action: string) => {
    switch (action) {
        case "created":
            return <AddCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />;
        case "title_changed":
            return <EditOutlinedIcon sx={{ fontSize: 18 }} />;
        case "status_changed":
        case "custom_status_changed":
            return <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />;
        case "priority_changed":
            return <FlagOutlinedIcon sx={{ fontSize: 18 }} />;
        case "effort_changed":
            return <TimelineRoundedIcon sx={{ fontSize: 18 }} />;
        case "assignee_changed":
        case "reporter_changed":
        case "milestone_assignee_added":
        case "milestone_assignee_removed":
            return <AssignmentIndRoundedIcon sx={{ fontSize: 18 }} />;
        case "due_date_changed":
        case "start_date_changed":
            return <CalendarMonthRoundedIcon sx={{ fontSize: 18 }} />;
        case "description_edited":
            return <EditOutlinedIcon sx={{ fontSize: 18 }} />;
        case "tags_changed":
            return <LocalOfferOutlinedIcon sx={{ fontSize: 18 }} />;
        case "project_changed":
            return <FolderOutlinedIcon sx={{ fontSize: 18 }} />;
        case "custom_field_changed":
            return <TuneRoundedIcon sx={{ fontSize: 18 }} />;
        case "closed":
            return <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />;
        case "reopened":
            return <RestoreRoundedIcon sx={{ fontSize: 18 }} />;
        case "deleted":
            return <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />;
        case "attachment_added":
        case "attachment_removed":
            return <AttachFileRoundedIcon sx={{ fontSize: 18 }} />;
        case "comment_added":
        case "comment_edited":
        case "comment_deleted":
            return <ChatBubbleOutlineRoundedIcon sx={{ fontSize: 18 }} />;
        case "pr_comment_added":
            return <GitHubIcon sx={{ fontSize: 18 }} />;
        case "pr_linked":
            return <CallSplitRoundedIcon sx={{ fontSize: 18 }} />;
        case "pr_unlinked":
            return <LinkOffRoundedIcon sx={{ fontSize: 18 }} />;
        default:
            return <HistoryRoundedIcon sx={{ fontSize: 18 }} />;
    }
};

// Derive "owner/repo#number" from a PR URL like
// "https://github.com/acme/rocket/pull/42". Returns null when the URL
// doesn't fit the canonical PR shape — defensive against malformed
// activity metadata.
const formatPrRefFromUrl = (url: unknown): string | null => {
    if (typeof url !== "string") return null;
    const m = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
    return m ? `${m[1]}/${m[2]}#${m[3]}` : null;
};

// Render branch for `pr_comment_added` activity rows. The row's actor
// is `null` (GitHub commenters aren't Genos users); identity comes from
// `metadata.github_username` + `metadata.github_avatar_url`. Layout
// breaks out of the parent's one-line `Stack` so we can fit a header
// line + an italic excerpt block underneath.
const PrCommentActivityRow = ({
    activity,
    isDark,
}: {
    activity: TaskActivityProps;
    isDark: boolean;
}) => {
    const { t, locale } = useTranslation(withTasks);
    const metadata = activity.metadata ?? {};
    const githubUsername =
        typeof metadata.github_username === "string"
            ? metadata.github_username
            : t.tasks.activity.githubUser;
    const githubAvatarUrl =
        typeof metadata.github_avatar_url === "string"
            ? (metadata.github_avatar_url as string)
            : undefined;
    const commentUrl =
        typeof metadata.comment_url === "string" ? (metadata.comment_url as string) : undefined;
    const commentExcerpt =
        typeof metadata.comment_excerpt === "string" ? (metadata.comment_excerpt as string) : "";
    const prRef = formatPrRefFromUrl(metadata.pr_url);
    const commentKind =
        metadata.comment_kind === "review" ? "review" : ("issue" as "review" | "issue");
    const filePath = typeof metadata.file_path === "string" ? metadata.file_path : null;
    const line = typeof metadata.line === "number" ? metadata.line : null;
    // The backend caps excerpts at 280 chars — show "…" so the user
    // knows there may be more content behind the link.
    const wasTruncated = commentExcerpt.length === 280;

    return (
        <Stack
            alignItems="flex-start"
            component={commentUrl ? "a" : "div"}
            direction="row"
            href={commentUrl}
            rel={commentUrl ? "noopener noreferrer" : undefined}
            spacing={1.25}
            target={commentUrl ? "_blank" : undefined}
            sx={{
                py: 1,
                px: 1,
                borderRadius: "8px",
                textDecoration: "none",
                color: "inherit",
                cursor: commentUrl ? "pointer" : "default",
                "&:hover": {
                    background: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
                },
            }}
        >
            <BaseAvatar name={githubUsername} size="sm" src={githubAvatarUrl} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack
                    alignItems="center"
                    direction="row"
                    spacing={0.75}
                    sx={{ flexWrap: "wrap", rowGap: 0.25 }}
                >
                    <Box
                        sx={{
                            color: isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)",
                            display: "flex",
                            alignItems: "center",
                        }}
                    >
                        <GitHubIcon sx={{ fontSize: 16 }} />
                    </Box>
                    <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                        @{githubUsername}
                    </Typography>
                    <Typography
                        level="body-sm"
                        sx={{
                            color: isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.65)",
                        }}
                    >
                        {t.tasks.activity.commentedOn}
                    </Typography>
                    {prRef && (
                        <Typography
                            level="body-sm"
                            sx={{
                                fontFamily: "monospace",
                                fontSize: "0.8rem",
                                color: isDark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)",
                            }}
                        >
                            {prRef}
                        </Typography>
                    )}
                    {commentKind === "review" && filePath && (
                        <Typography
                            level="body-xs"
                            sx={{
                                fontFamily: "monospace",
                                color: isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.45)",
                            }}
                        >
                            {fmt(t.tasks.activity.onFile, { file: filePath })}
                            {line != null ? `:${line}` : ""}
                        </Typography>
                    )}
                    <Box sx={{ flexGrow: 1 }} />
                    <Typography
                        level="body-xs"
                        sx={{
                            color: isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {formatRelative(activity.tsCreatedAt, t.tasks.activity, locale)}
                    </Typography>
                </Stack>
                {commentExcerpt && (
                    <Box
                        sx={{
                            mt: 0.5,
                            ml: 3,
                            pl: 1.5,
                            py: 0.5,
                            borderLeft: "2px solid",
                            borderLeftColor: isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.1)",
                        }}
                    >
                        <Typography
                            level="body-sm"
                            sx={{
                                color: isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.65)",
                                fontStyle: "italic",
                                whiteSpace: "pre-wrap",
                                overflowWrap: "anywhere",
                            }}
                        >
                            {commentExcerpt}
                            {wasTruncated ? "…" : ""}
                        </Typography>
                    </Box>
                )}
            </Box>
        </Stack>
    );
};

// Render branch for a status change that was an automatic PR-merge
// close (`metadata.closedByPrMerge`). The GitHub webhook is
// unauthenticated, so the underlying row has a null actor and would
// otherwise read as an anonymous "Someone changed status from Open to
// Closed". Here we attribute it to the merged PR instead, linking the
// PR ref when `metadata.prUrl` is present, and still show the
// Open → Closed status chips for continuity with the other rows.
const PrMergeCloseActivityRow = ({
    activity,
    isDark,
}: {
    activity: TaskActivityProps;
    isDark: boolean;
}) => {
    const { t, locale } = useTranslation(withTasks);
    const metadata = activity.metadata ?? {};
    const prUrl = typeof metadata.prUrl === "string" ? (metadata.prUrl as string) : undefined;
    const prRef = formatPrRefFromUrl(prUrl);
    const oldStatus = typeof activity.oldValue === "string" ? activity.oldValue : null;
    const newStatus = typeof activity.newValue === "string" ? activity.newValue : null;
    const mutedColor = isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.65)";

    return (
        <Stack
            alignItems="center"
            direction="row"
            spacing={1.25}
            sx={{
                py: 1,
                px: 1,
                borderRadius: "8px",
                "&:hover": {
                    background: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
                },
            }}
        >
            <BaseAvatar>
                <GitHubIcon sx={{ fontSize: 18 }} />
            </BaseAvatar>
            <Box
                sx={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 0.75,
                    flexWrap: "wrap",
                }}
            >
                <Box
                    sx={{
                        color: isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)",
                        display: "flex",
                        alignItems: "center",
                    }}
                >
                    <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />
                </Box>
                <Typography level="body-sm" sx={{ color: mutedColor }}>
                    {t.tasks.activity.autoClosedWhen}
                </Typography>
                {prRef ? (
                    <Typography
                        component={prUrl ? "a" : "span"}
                        href={prUrl}
                        level="body-sm"
                        rel={prUrl ? "noopener noreferrer" : undefined}
                        target={prUrl ? "_blank" : undefined}
                        sx={{
                            fontFamily: "monospace",
                            fontSize: "0.8rem",
                            textDecoration: "none",
                            color: isDark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)",
                        }}
                    >
                        {prRef}
                    </Typography>
                ) : (
                    <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                        {t.tasks.activity.pullRequest}
                    </Typography>
                )}
                <Typography level="body-sm" sx={{ color: mutedColor }}>
                    {t.tasks.activity.wasMerged}
                </Typography>
                {oldStatus && <ValueChip fieldName="status" isDark={isDark} label={oldStatus} />}
                {oldStatus && newStatus && (
                    <Typography
                        level="body-sm"
                        sx={{ color: isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.45)" }}
                    >
                        →
                    </Typography>
                )}
                {newStatus && <ValueChip fieldName="status" isDark={isDark} label={newStatus} />}
                <Box sx={{ flexGrow: 1 }} />
                <Typography
                    level="body-xs"
                    sx={{
                        color: isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)",
                        whiteSpace: "nowrap",
                    }}
                >
                    {formatRelative(activity.tsCreatedAt, t.tasks.activity, locale)}
                </Typography>
            </Box>
        </Stack>
    );
};

/** The sentence of a row a project rule wrote (MIP-2500), with the rule's name isolated: a name
 *  in another script cannot reorder the words around it. */
const automationSentence = (
    activity: TaskActivityProps,
    messages: ActivityMessages
): ReactNode[] => {
    const metadata = activity.metadata ?? {};
    const rule = typeof metadata.ruleName === "string" ? metadata.ruleName : "";
    const code = typeof metadata.reason === "string" ? metadata.reason : "";
    // A milestone's row carries its id: "this task" would be wrong there (MIP-2540).
    const reasons: Record<string, string> = {
        ...messages.automation.reasons,
        ...(metadata.milestoneId != null ? messages.automation.milestoneReasons : {}),
    };
    const reason = Object.prototype.hasOwnProperty.call(reasons, code) ? reasons[code] : "";
    let template: string;
    if (activity.actionType === "automation_applied") {
        template =
            metadata.toProjectId != null ? messages.automation.moved : messages.automation.changed;
    } else {
        template = reason ? messages.automation.notApplied : messages.automation.notAppliedPlain;
    }
    // Split first, so a rule's name cannot add a placeholder.
    return template.split(/(\{rule\}|\{reason\})/).map((part, index) => {
        if (part === "{rule}") return <bdi key={index}>{rule}</bdi>;
        return part === "{reason}" ? reason : part;
    });
};

// A project rule acted, or could not (`automation_applied` / `automation_refused`). The row is
// attributed to the rule, not to its owner, who did nothing at that moment.
const AutomationActivityRow = ({ activity }: { activity: TaskActivityProps }) => {
    const { t, locale } = useTranslation(withTasks);
    return (
        <Stack
            alignItems="center"
            data-automation-row=""
            direction="row"
            spacing={1.25}
            sx={{
                py: 1,
                px: 1,
                borderRadius: "8px",
                "&:hover": { background: g.hover },
            }}
        >
            <BaseAvatar>
                <BoltRoundedIcon sx={{ fontSize: 18 }} />
            </BaseAvatar>
            <Box
                sx={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 0.75,
                    flexWrap: "wrap",
                }}
            >
                <Typography
                    level="body-sm"
                    sx={{
                        color: g.text.secondary,
                        overflowWrap: "anywhere",
                    }}
                >
                    {automationSentence(activity, t.tasks.activity)}
                </Typography>
                <Box sx={{ flexGrow: 1 }} />
                <Typography
                    level="body-xs"
                    sx={{
                        color: g.text.tertiary,
                        whiteSpace: "nowrap",
                    }}
                >
                    {formatRelative(activity.tsCreatedAt, t.tasks.activity, locale)}
                </Typography>
            </Box>
        </Stack>
    );
};

// Render branch for a GitHub PR auto-linked to this task (`pr_linked`).
// The link is established when a PR is opened on a branch whose name
// carries the task's display id. Like the other GitHub rows the actor is
// null, so we anchor on a GitHub avatar and surface the PR ref (linked to
// the PR) plus the head branch chip that established the link.
const PrLinkActivityRow = ({
    activity,
    isDark,
}: {
    activity: TaskActivityProps;
    isDark: boolean;
}) => {
    const { t, locale } = useTranslation(withTasks);
    const metadata = activity.metadata ?? {};
    const prUrl = typeof metadata.pr_url === "string" ? (metadata.pr_url as string) : undefined;
    const prRef = formatPrRefFromUrl(prUrl);
    const branch = typeof metadata.branch === "string" ? (metadata.branch as string) : null;
    const mutedColor = isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.65)";

    return (
        <Stack
            alignItems="center"
            direction="row"
            spacing={1.25}
            sx={{
                py: 1,
                px: 1,
                borderRadius: "8px",
                "&:hover": {
                    background: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
                },
            }}
        >
            <BaseAvatar>
                <GitHubIcon sx={{ fontSize: 18 }} />
            </BaseAvatar>
            <Box
                sx={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 0.75,
                    flexWrap: "wrap",
                }}
            >
                <Box
                    sx={{
                        color: isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)",
                        display: "flex",
                        alignItems: "center",
                    }}
                >
                    <CallSplitRoundedIcon sx={{ fontSize: 18 }} />
                </Box>
                <Typography level="body-sm" sx={{ color: mutedColor }}>
                    {t.tasks.activity.linkedPullRequest}
                </Typography>
                {prRef ? (
                    <Typography
                        component={prUrl ? "a" : "span"}
                        href={prUrl}
                        level="body-sm"
                        rel={prUrl ? "noopener noreferrer" : undefined}
                        target={prUrl ? "_blank" : undefined}
                        sx={{
                            fontFamily: "monospace",
                            fontSize: "0.8rem",
                            textDecoration: "none",
                            color: isDark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)",
                        }}
                    >
                        {prRef}
                    </Typography>
                ) : (
                    <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                        {t.tasks.activity.pullRequest}
                    </Typography>
                )}
                {branch && (
                    <Chip
                        size="sm"
                        startDecorator={<CallSplitRoundedIcon sx={{ fontSize: 13 }} />}
                        sx={{ fontFamily: "monospace", fontSize: "0.72rem" }}
                        variant="outlined"
                    >
                        {branch}
                    </Chip>
                )}
                <Box sx={{ flexGrow: 1 }} />
                <Typography
                    level="body-xs"
                    sx={{
                        color: isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)",
                        whiteSpace: "nowrap",
                    }}
                >
                    {formatRelative(activity.tsCreatedAt, t.tasks.activity, locale)}
                </Typography>
            </Box>
        </Stack>
    );
};

// What a `pr_unlinked` row points at (MIP-834): a link someone took back from
// this task. The PR ref (linked to the PR) when the link had one, else the
// repo and branch of a branch-only link. The delivery row itself is gone, so
// this reads the snapshot in the row's metadata.
const PrUnlinkedRef = ({
    metadata,
    isDark,
}: {
    metadata: Record<string, unknown> | null | undefined;
    isDark: boolean;
}) => {
    const { t } = useTranslation(withTasks);
    const prUrl = typeof metadata?.pr_url === "string" ? (metadata.pr_url as string) : undefined;
    const prRef = formatPrRefFromUrl(prUrl);
    const repo = typeof metadata?.repo === "string" ? (metadata.repo as string) : null;
    const branch = typeof metadata?.branch === "string" ? (metadata.branch as string) : null;
    const style = {
        fontFamily: "monospace",
        fontSize: "0.8rem",
        textDecoration: "none",
        color: isDark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)",
    } as const;
    if (prRef) {
        return (
            <Typography
                component="a"
                href={prUrl}
                level="body-sm"
                rel="noopener noreferrer"
                sx={style}
                target="_blank"
            >
                {prRef}
            </Typography>
        );
    }
    const label = [repo, branch].filter(Boolean).join(" ");
    return (
        <Typography level="body-sm" sx={style}>
            {label || t.tasks.activity.pullRequest}
        </Typography>
    );
};

// "just now" / "5 minutes ago" / "2 hours ago" / "May 1, 2026" - the shared formatter
// (also the Last Progress column's), kept under the name this file already uses. The date
// is in the app's language, not the browser's (MIP-1807).
const formatRelative = (iso: string, messages: ActivityMessages, locale: Locale): string =>
    formatRelativeAge(iso, messages, Date.now(), locale);

// Best-effort label formatter for old/new value chips. Numbers that
// look like user ids get resolved against `teamMemberProfiles`;
// relation-id fields (parent task / milestone / sprint) prefer the
// human-readable title stashed in `metadata.oldLabel` / `newLabel`
// by the backend signal, falling back to "#<id>" so a missing /
// stale relation still renders something useful. Everything else
// is stringified.
const RELATION_ID_FIELDS = new Set(["parent_task_id", "milestone_id", "sprint_id", "project_id"]);

// A stored value that is not a string / number: an object or a list. We know
// the shapes of the few the backend writes on purpose (tags, a custom field's
// labels, the `created` row - handled where they are drawn); this is the net
// under every other one, so a payload added later shows up as words and not as
// `{"key":"value"}`. Strings and numbers are kept, in the order they appear;
// booleans and nulls say nothing without their key, and an object nested more
// than two levels deep is not worth chasing.
const MAX_READABLE_DEPTH = 2;
const readableParts = (value: unknown, depth = 0): string[] => {
    if (typeof value === "string") return value.trim() === "" ? [] : [value];
    if (typeof value === "number") return Number.isFinite(value) ? [String(value)] : [];
    if (value == null || typeof value !== "object" || depth >= MAX_READABLE_DEPTH) return [];
    const items = Array.isArray(value) ? value : Object.values(value);
    return items.flatMap((item) => readableParts(item, depth + 1));
};

// The value of a `created` row. The backend records the task's starting state
// as `{ title, status, is_milestone }` (a row written before that was a bare
// string). The title is the task's own title and already on screen, so only
// the status and the milestone flag are used. Null for anything that is not a
// plain object, which keeps rendering through `formatValue` as before.
type CreatedSummary = { status: string | null; isMilestone: boolean };
const readCreatedValue = (value: unknown): CreatedSummary | null => {
    if (value == null || typeof value !== "object" || Array.isArray(value)) return null;
    const { status, is_milestone: isMilestone } = value as Record<string, unknown>;
    return {
        status: typeof status === "string" && status.trim() !== "" ? status : null,
        isMilestone: isMilestone === true,
    };
};

const formatValue = (
    value: unknown,
    fieldName: string | null,
    teamMemberProfiles: Record<string, UserProps>,
    metadata: Record<string, unknown> | null | undefined,
    side: "old" | "new",
    resolveTaskDisplayId: (id: unknown) => string | null,
    noneLabel: string
): { label: string; isUser: boolean } => {
    if (value == null || value === "") return { label: noneLabel, isUser: false };
    const looksLikeUserId =
        fieldName === "assignee_id" ||
        fieldName === "reporter_id" ||
        fieldName === "milestone_assignee";
    if (looksLikeUserId) {
        const profile = teamMemberProfiles[String(value)];
        if (profile?.userName) {
            return { label: profile.userName, isUser: true };
        }
    }
    if (fieldName && RELATION_ID_FIELDS.has(fieldName)) {
        const labelKey = side === "old" ? "oldLabel" : "newLabel";
        const titleLabel = metadata?.[labelKey];
        const hasTitle = typeof titleLabel === "string" && titleLabel.trim() !== "";

        // Task references (parent task) render with the ticket-style
        // display id ("TP-38"): "Title (TP-38)". Prefer the id the backend
        // snapshotted into metadata; fall back to resolving against loaded
        // tasks so rows recorded before that metadata existed still upgrade.
        if (fieldName === "parent_task_id") {
            let idText = `#${value}`;
            const metaKey = side === "old" ? "oldDisplayId" : "newDisplayId";
            const metaDisplayId = metadata?.[metaKey];
            if (typeof metaDisplayId === "string" && metaDisplayId.trim() !== "") {
                idText = metaDisplayId;
            } else {
                const resolved = resolveTaskDisplayId(value);
                if (resolved) idText = resolved;
            }
            return {
                label: hasTitle ? `${titleLabel} (${idText})` : idText,
                isUser: false,
            };
        }

        // Milestones / sprints / projects have no ticket-style id, and their raw
        // primary key is meaningless to a human skimming the feed — show
        // the name alone, falling back to "#<id>" only when the name is
        // unavailable (e.g. the relation was deleted).
        return {
            label: hasTitle ? (titleLabel as string) : `#${value}`,
            isUser: false,
        };
    }
    // A custom-field row's raw values are option ids / user ids; the
    // signal snapshotted the readable labels (a list for a tag field).
    if (fieldName === "custom_field") {
        const label = metadata?.[side === "old" ? "oldLabel" : "newLabel"];
        if (Array.isArray(label)) {
            const names = label.filter((name) => typeof name === "string" && name !== "");
            return { label: names.length ? names.join(", ") : noneLabel, isUser: false };
        }
        if (typeof label === "string" && label !== "") return { label, isUser: false };
    }
    // Tags are stored as `[{ tagName }]`; show the names, not the JSON.
    if (fieldName === "tags" && Array.isArray(value)) {
        const names = value
            .map((tag) =>
                tag && typeof tag === "object" ? (tag as { tagName?: unknown }).tagName : tag
            )
            .filter((name) => typeof name === "string" && name !== "");
        return { label: names.length ? names.join(", ") : noneLabel, isUser: false };
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return { label: String(value), isUser: false };
    }
    // Any other object or list: what a person can read out of it, never its
    // JSON (MIP-947). Nothing readable in it reads as "None".
    return { label: readableParts(value).join(", ") || noneLabel, isUser: false };
};

type CustomStatusChange = {
    oldLabel?: string | null;
    newLabel?: string | null;
    oldColor?: string | null;
    newColor?: string | null;
    category: string;
};

const customStatusOf = (row: TaskActivityProps): CustomStatusChange | null => {
    const raw =
        row.actionType === "custom_status_changed"
            ? row.metadata
            : row.actionType === "status_changed"
              ? row.metadata?.customStatus
              : null;
    if (!raw || typeof raw !== "object") return null;
    const change = raw as Partial<CustomStatusChange>;
    return { ...change, category: change.category ?? "" };
};

// Diff-style actions whose verb expects both an old and a new chip
// ("changed X from A → B"). For these we always render *both* chips
// even when one side is null/empty — `formatValue` substitutes
// "None" — so the sentence never collapses into a misleading
// "changed effort from Low" when the previous value was unset.
// Other actions (created, attachment_added, comment_added, …) keep
// the existing "show chip only when there's something to show" rule.
const DIFF_ACTIONS = new Set([
    "title_changed",
    "status_changed",
    "custom_status_changed",
    "priority_changed",
    "effort_changed",
    "assignee_changed",
    "reporter_changed",
    "due_date_changed",
    "start_date_changed",
    "tags_changed",
    "parent_changed",
    "milestone_changed",
    "sprint_changed",
    "project_changed",
    "custom_field_changed",
]);

// Per-action sentence skeleton. The actor / chips are rendered
// outside; this returns the verb phrase only ("changed status from").
// `metadata` names the field of a custom-field row.
const verbFor = (
    action: string,
    messages: ActivityMessages,
    metadata?: Record<string, unknown> | null
): string => {
    switch (action) {
        case "created":
            return messages.verbs.created;
        case "title_changed":
            return messages.verbs.titleChanged;
        case "status_changed":
        case "custom_status_changed":
            return messages.verbs.statusChanged;
        case "priority_changed":
            return messages.verbs.priorityChanged;
        case "effort_changed":
            return messages.verbs.effortChanged;
        case "assignee_changed":
            return messages.verbs.assigneeChanged;
        case "reporter_changed":
            return messages.verbs.reporterChanged;
        case "due_date_changed":
            return messages.verbs.dueDateChanged;
        case "start_date_changed":
            return messages.verbs.startDateChanged;
        case "description_edited":
            return messages.verbs.descriptionEdited;
        case "tags_changed":
            return messages.verbs.tagsChanged;
        case "parent_changed":
            return messages.verbs.parentChanged;
        case "milestone_changed":
            return messages.verbs.milestoneChanged;
        case "sprint_changed":
            return messages.verbs.sprintChanged;
        case "project_changed":
            return messages.verbs.projectChanged;
        case "custom_field_changed": {
            const name = metadata?.fieldName;
            return fmt(messages.verbs.customFieldChanged, {
                field:
                    typeof name === "string" && name !== ""
                        ? name
                        : messages.verbs.customFieldUnnamed,
            });
        }
        case "closed":
            return messages.verbs.closed;
        case "reopened":
            return messages.verbs.reopened;
        case "deleted":
            return messages.verbs.deleted;
        case "attachment_added":
            return messages.verbs.attachmentAdded;
        case "attachment_removed":
            return messages.verbs.attachmentRemoved;
        case "comment_added":
            return messages.verbs.commentAdded;
        case "comment_edited":
            return messages.verbs.commentEdited;
        case "comment_deleted":
            return messages.verbs.commentDeleted;
        case "milestone_assignee_added":
            return messages.verbs.milestoneAssigneeAdded;
        case "milestone_assignee_removed":
            return messages.verbs.milestoneAssigneeRemoved;
        case "pr_unlinked":
            return messages.verbs.prUnlinked;
        default:
            return action.replace(/_/g, " ");
    }
};

const ValueChip = ({
    label,
    fieldName,
    isDark,
}: {
    label: string;
    /** The backend `field_name` for this activity row. Drives the
     *  palette so status / priority / effort chips inherit the same
     *  swatches used elsewhere in the task UI. */
    fieldName?: string | null;
    isDark: boolean;
}) => {
    const { t } = useTranslation(withTasks);
    // A status or priority is drawn the way it is everywhere else (MIP-1122).
    if (fieldName === "status" && isStatusName(label)) return <StatusLabel status={label} />;
    if (fieldName === "priority" && isPriorityName(label)) {
        return <PriorityIcon priority={label} showLabel />;
    }
    // ...and so is an effort level (the table's chip; MIP-1157).
    if (fieldName === "effort_level" && label) return <EffortLabel level={label} />;
    const palette = paletteFor(fieldName, label);
    const displayLabel =
        fieldName === "status" || fieldName === "priority" || fieldName === "effort_level"
            ? taskMetaLabel(label, t.tasks.filters)
            : label;
    return (
        <Chip
            size="sm"
            variant="soft"
            sx={{
                fontSize: "0.72rem",
                fontWeight: 500,
                ...(palette
                    ? { background: palette.background, color: palette.color }
                    : {
                          background: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
                          color: isDark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.75)",
                      }),
            }}
        >
            {displayLabel}
        </Chip>
    );
};

// "10:02–10:14" (one time when both ends fall in the same minute; each end carries its
// date when the session crosses midnight), in the app's language.
const formatSessionRange = (from: number | null, to: number | null, locale: Locale): string => {
    if (from == null || to == null) return "";
    try {
        const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
        const withDay = new Intl.DateTimeFormat(locale, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
        const sameDay = new Date(from).toDateString() === new Date(to).toDateString();
        const fmtOne = (ms: number) => (sameDay ? time : withDay).format(new Date(ms));
        const a = fmtOne(from);
        const b = fmtOne(to);
        return a === b ? a : `${a}–${b}`;
    } catch {
        return "";
    }
};

/**
 * One agent session's consecutive rows, folded (MIP-2005): "Claude · 6 changes ·
 * 10:02–10:14". A real button (Enter / Space, `aria-expanded`, focus ring) that opens
 * the rows underneath, each drawn by the same `renderRow` as any other row. Collapsed
 * by default: the point is to keep a person's own changes in view.
 */
const AgentSessionBlock = ({
    entry,
    renderRow,
    focusIds,
}: {
    entry: Extract<ActivityEntry, { kind: "session" }>;
    renderRow: (row: TaskActivityProps) => ReactElement;
    /** History rows a link named (MIP-2834): a session that holds one starts open. */
    focusIds: ReadonlySet<number>;
}) => {
    const { t, locale } = useTranslation(withTasks);
    const [open, setOpen] = useState(() =>
        entry.rows.some((r) => focusIds.has(Number(r.activityId)))
    );
    const panelId = useId();
    const { via, rows } = entry;
    const messages = t.tasks.activity;
    const appLabel = via.app
        ? messages.via.apps[via.app]
        : (via.name ??
          (via.kind === "mcp" ? messages.session.appMcp : messages.session.appApiKey));
    const label = fmt(messages.session.summary, {
        app: appLabel,
        count: rows.length,
        range: formatSessionRange(entry.from, entry.to, locale),
    })
        .replace(/\s·\s*$/, "")
        .trim();
    const action = fmt(open ? messages.session.collapse : messages.session.expand, {
        count: rows.length,
    });

    return (
        <Box data-agent-session="" sx={{ borderRadius: "8px" }}>
            <Box
                aria-controls={panelId}
                aria-expanded={open}
                aria-label={`${label}. ${action}`}
                component="button"
                type="button"
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    width: "100%",
                    minHeight: 44,
                    px: 1,
                    py: 0.75,
                    border: 0,
                    borderRadius: "8px",
                    background: "transparent",
                    color: g.text.secondary,
                    font: "inherit",
                    textAlign: "start",
                    cursor: "pointer",
                    touchAction: "manipulation",
                    "&:hover": {
                        background: g.hover,
                    },
                    "&:focus-visible": { ...focusRing, outlineOffset: "-2px" },
                }}
                onClick={() => setOpen((v) => !v)}
            >
                <KeyboardArrowDownRoundedIcon
                    sx={{
                        fontSize: 20,
                        flexShrink: 0,
                        transition: "transform 0.15s",
                        transform: open ? "rotate(0deg)" : "rotate(-90deg)",
                        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                        "[dir=rtl] &": {
                            transform: open ? "rotate(0deg)" : "rotate(90deg)",
                        },
                    }}
                />
                <Typography
                    level="body-sm"
                    sx={{ color: "inherit", fontWeight: 600, overflowWrap: "anywhere" }}
                >
                    {label}
                </Typography>
                <ViaChip source={via} />
            </Box>
            {open && (
                <Box
                    id={panelId}
                    sx={{
                        ml: 2.5,
                        pl: 0.5,
                        borderInlineStart: "2px solid",
                        borderColor: g.border.default,
                    }}
                >
                    {rows.map((row) => renderRow(row))}
                </Box>
            )}
        </Box>
    );
};

/**
 * Audit-log feed for the "Activity" tab. The data is owned + fetched by
 * `TaskPreview` (alongside `taskComments` / `taskNotes`) and passed in
 * pre-loaded, so this component can be unmounted/remounted by the
 * JoyUI `TabPanel` without triggering a refetch + loading flash on
 * every visit.
 *
 * Rendering strategy: simple chronological list (newest at top — the
 * API already orders that way). Each row has a tiny actor avatar, an
 * action icon, a one-line sentence with optional value chips, and a
 * relative timestamp. No virtualization yet — most tasks accumulate
 * tens of rows, not thousands.
 */
export const TaskActivityFeed = ({
    activities,
    isLoading,
    loadFailed,
    onRetry,
    allTasks,
    taskId,
    comments,
    myself,
    setMyself,
    socket,
    useTEM,
    useCM,
    useUISM,
}: TaskActivityFeedProps) => {
    const { t, locale } = useTranslation(withTasks);
    const { mode } = useColorScheme();
    const isDark = mode === "dark";

    const teamMemberProfiles = useTEM.teamMemberProfiles ?? {};

    const empty = useMemo(() => activities.length === 0, [activities]);

    // A session's consecutive agent rows fold into one block (MIP-2005).
    const entries = useMemo(
        () => groupAgentSessions(activities, myself.userId),
        [activities, myself.userId]
    );

    // History rows a link named (`?activity=<id>,<id>`, MIP-2834): drawn with a ring, the first
    // scrolled into view once.
    const focusIds = useMemo(
        () => new Set(parseActivityRows(window.location.search)),
        // The rows load after the tab opens, so a change of the list re-reads the address.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [activities]
    );
    const scrolled = useRef(false);
    const focusRef = (node: HTMLElement | null) => {
        if (!node || scrolled.current) return;
        scrolled.current = true;
        node.scrollIntoView?.({ block: "center" });
    };
    useEffect(() => {
        scrolled.current = false;
    }, [taskId]);

    // Best-effort raw-task-id → display-id ("PRF-123") map for parent
    // references on rows recorded before the backend snapshotted the
    // display id into metadata. Same-project only (that's what's
    // loaded); cross-project parents fall back to "#id".
    const taskDisplayIdById = useMemo(() => {
        const map = new Map<number, string>();
        for (const t of allTasks) {
            if (t.id == null) continue;
            const id = Number(t.id);
            if (Number.isFinite(id)) map.set(id, formatTaskDisplayId(t));
        }
        return map;
    }, [allTasks]);
    const resolveTaskDisplayId = (id: unknown): string | null => {
        const numeric = Number(id);
        if (!Number.isFinite(numeric)) return null;
        return taskDisplayIdById.get(numeric) ?? null;
    };

    // The project of the task the feed is about, to name a category's default status.
    const feedProjectId = useMemo(() => {
        const task =
            taskId != null ? allTasks.find((t) => Number(t.id) === Number(taskId)) : undefined;
        return task?.projectId ?? null;
    }, [allTasks, taskId]);

    const drawRow = (row: TaskActivityProps) => {
        const el = renderRow(row);
        if (!focusIds.has(Number(row.activityId))) return el;
        return (
            <Box
                key={row.activityId}
                ref={focusRef}
                data-activity-focus=""
                sx={{
                    borderRadius: "8px",
                    outline: `2px solid ${g.accent.border}`,
                    outlineOffset: "-2px",
                    background: g.accent.subtle,
                }}
            >
                {el}
            </Box>
        );
    };

    const renderRow = (row: TaskActivityProps) => {
        // PR-comment rows render in a custom layout (GitHub
        // identity, expandable excerpt). Branch out early so we
        // don't fall through the generic actor/verb/chip path.
        if (row.actionType === "pr_comment_added") {
            return <PrCommentActivityRow key={row.activityId} activity={row} isDark={isDark} />;
        }
        // A PR auto-linked to this task (branch name carries the
        // task's display id) gets a GitHub-styled link row.
        if (row.actionType === "pr_linked") {
            return <PrLinkActivityRow key={row.activityId} activity={row} isDark={isDark} />;
        }
        if (row.actionType === "automation_applied" || row.actionType === "automation_refused") {
            return <AutomationActivityRow key={row.activityId} activity={row} />;
        }
        // A status change tagged as an automatic PR-merge close
        // gets its own attribution row (the underlying actor is
        // null because the webhook is unauthenticated).
        if (row.actionType === "status_changed" && row.metadata?.closedByPrMerge === true) {
            return <PrMergeCloseActivityRow key={row.activityId} activity={row} isDark={isDark} />;
        }
        // An automatic row has no actor: Genos wrote it (MIP-2025).
        const byGenos = isGenosAuthor(row.actor?.userId);
        const actorName = byGenos
            ? t.admin.brand.name
            : (row.actor?.userName ?? t.tasks.activity.someone);
        const oldFmt = formatValue(
            row.oldValue,
            row.fieldName,
            teamMemberProfiles,
            row.metadata,
            "old",
            resolveTaskDisplayId,
            t.tasks.meta.none
        );
        const newFmt = formatValue(
            row.newValue,
            row.fieldName,
            teamMemberProfiles,
            row.metadata,
            "new",
            resolveTaskDisplayId,
            t.tasks.meta.none
        );
        // Diff-style verbs ("changed X from … →") always need
        // both sides so the sentence stays coherent even when
        // the prior value was unset (e.g. priority None → High).
        const isDiffAction = DIFF_ACTIONS.has(row.actionType);
        const showOldChip = isDiffAction || (row.oldValue != null && row.oldValue !== "");
        // The "created" row of a task carries its starting state as an
        // object (MIP-947): one status chip, plus a "Milestone" word
        // when that is what was created. No status, no chip.
        const created = row.actionType === "created" ? readCreatedValue(row.newValue) : null;
        const showNewChip = created
            ? created.status != null
            : isDiffAction || (row.newValue != null && row.newValue !== "");

        // A change between a project's own statuses (MIP-2493): on a status row they ride in
        // `metadata.customStatus`; a change inside one category is its own row.
        const custom = customStatusOf(row);
        const customChip = (side: "old" | "new") => {
            if (!custom) return null;
            const category =
                row.actionType === "status_changed"
                    ? String((side === "old" ? row.oldValue : row.newValue) ?? "")
                    : custom.category;
            if (!category) return null;
            return (
                <ActivityStatusChip
                    category={category}
                    color={side === "old" ? custom.oldColor : custom.newColor}
                    label={side === "old" ? custom.oldLabel : custom.newLabel}
                    projectId={feedProjectId}
                />
            );
        };

        // Prefer the team-member profile (richer presence /
        // online status) over `row.actor`, which carries only
        // the basics needed for the audit log payload. Fall
        // back to `row.actor` when the actor isn't a current
        // team member (e.g. ex-member, system actor).
        const actorId = row.actor?.userId;
        // Made through a connected AI app or an API key (MIP-1376): a chip,
        // beside the avatar and name, which stay as they were.
        const via = viaSourceOfRow(row, myself.userId);
        // Why a status changed, when the caller said (MIP-1997).
        const reason = statusReasonOf(row, comments);
        const avatarUser =
            (actorId != null
                ? (teamMemberProfiles[String(actorId)] as UserProps | undefined)
                : undefined) ?? (row.actor as UserProps | undefined);

        return (
            <Box
                key={row.activityId}
                sx={{
                    borderRadius: "8px",
                    "&:hover": {
                        background: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
                    },
                }}
            >
                <Stack
                    alignItems="flex-start"
                    direction="row"
                    spacing={1.25}
                    sx={{ py: 1, px: 1 }}
                >
                    {byGenos ? (
                        <GenosAuthorAvatar size={30} />
                    ) : (
                        <AvatarWithStatus
                            avatarSize={30}
                            avatarUser={avatarUser}
                            isYou={actorId != null && String(myself.userId) === String(actorId)}
                            myself={myself}
                            setMyself={setMyself}
                            showPulseDot={false}
                            socket={socket}
                            useCM={useCM}
                            useUISM={useUISM}
                        />
                    )}
                    <Box
                        sx={{
                            flex: 1,
                            display: "flex",
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 0.75,
                            flexWrap: "wrap",
                        }}
                    >
                        <Box
                            sx={{
                                color: isDark ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.5)",
                                display: "flex",
                                alignItems: "center",
                            }}
                        >
                            {actionIcon(row.actionType)}
                        </Box>
                        <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                            {actorName}
                        </Typography>
                        <Typography
                            level="body-sm"
                            sx={{
                                color: isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.65)",
                            }}
                        >
                            {verbFor(row.actionType, t.tasks.activity, row.metadata)}
                        </Typography>
                        {row.actionType === "pr_unlinked" && (
                            <PrUnlinkedRef isDark={isDark} metadata={row.metadata} />
                        )}
                        {showOldChip &&
                            (customChip("old") ?? (
                                <ValueChip
                                    fieldName={row.fieldName}
                                    isDark={isDark}
                                    label={oldFmt.label}
                                />
                            ))}
                        {showOldChip && showNewChip && (
                            <Typography
                                level="body-sm"
                                sx={{
                                    color: isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.45)",
                                }}
                            >
                                →
                            </Typography>
                        )}
                        {created?.isMilestone && (
                            <Typography
                                level="body-sm"
                                sx={{
                                    color: isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.45)",
                                }}
                            >
                                {t.tasks.fields.milestone}
                            </Typography>
                        )}
                        {showNewChip &&
                            (customChip("new") ?? (
                                <ValueChip
                                    // The row has no field_name, but this
                                    // chip IS a status: name it so it gets
                                    // the status colours and translation.
                                    fieldName={created ? "status" : row.fieldName}
                                    isDark={isDark}
                                    label={created?.status ?? newFmt.label}
                                />
                            ))}
                        {via &&
                            (via.app && taskId != null ? (
                                // The official app's mark opens the "why did my agent do this?" card
                                // (MIP-2833); the request goes out only when it is opened.
                                <ChangeReadsMark
                                    activityId={row.activityId}
                                    at={row.tsCreatedAt}
                                    source={via}
                                    taskId={taskId}
                                    ownRow={
                                        actorId != null &&
                                        String(myself.userId) === String(actorId)
                                    }
                                />
                            ) : (
                                <ViaChip source={via} />
                            ))}
                        <Box sx={{ flexGrow: 1 }} />
                        <Typography
                            level="body-xs"
                            sx={{
                                color: isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)",
                                whiteSpace: "nowrap",
                            }}
                        >
                            {formatRelative(row.tsCreatedAt, t.tasks.activity, locale)}
                        </Typography>
                    </Box>
                </Stack>
                {reason && (
                    <Typography
                        data-status-reason=""
                        level="body-xs"
                        sx={{
                            pb: 1,
                            pl: 6.5,
                            pr: 1,
                            fontStyle: "italic",
                            overflowWrap: "anywhere",
                            color: g.text.secondary,
                        }}
                    >
                        {fmt(t.tasks.activity.session.reason, { reason })}
                    </Typography>
                )}
                {taskId != null && keepsPreviousBody(row) && (
                    <Box sx={{ pb: 1, px: 1 }}>
                        <RestoreBodyControl
                            activity={row}
                            taskId={taskId}
                            viewerId={myself.userId}
                        />
                    </Box>
                )}
            </Box>
        );
    };

    return (
        <Stack spacing={0.5} sx={{ p: 1 }}>
            {empty && (
                <DataState
                    error={loadFailed}
                    hasData={false}
                    loading={isLoading}
                    // Silent while loading: the fetch is sub-100ms and a skeleton
                    // flicker would itself read as a refresh (see `isLoading`).
                    skeleton={null}
                    empty={{
                        body: t.tasks.activity.emptyBody,
                        "data-empty": "task-activity",
                        icon: <HistoryRoundedIcon />,
                        title: t.tasks.activity.empty,
                    }}
                    errorState={{
                        title: t.tasks.activity.loadFailed,
                        onRetry,
                        "data-error": "task-activity",
                    }}
                />
            )}

            {entries.map((entry) =>
                entry.kind === "row" ? (
                    drawRow(entry.row)
                ) : (
                    <AgentSessionBlock
                        key={entry.key}
                        entry={entry}
                        focusIds={focusIds}
                        renderRow={drawRow}
                    />
                )
            )}
        </Stack>
    );
};
