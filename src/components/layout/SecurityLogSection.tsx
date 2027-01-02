import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import { Box, Chip, Sheet, Stack, Typography } from "@mui/joy";

import { useAuth } from "../../context/authState";
import { fmtNodes } from "../../features/tasks/automation/fmtNodes";
import { loadTeamProjects } from "../../features/tasks/services/loadTeamProjects";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { fmt, useTranslation } from "../../i18n";
import { withSettings } from "../../i18n/sections/settings";
import { channelService } from "../../services/channel/channelService";
import { listTeamSecurityEvents, SecurityEvent } from "../../services/developerApi";
import { LoadMoreList } from "../ui/misc/LoadMoreList";

type Props = {
    teamId: string;
};

// On a phone both lines of a row wrap: the key or app named on the first (MIP-4321) and the
// address on the second (MIP-2612) are what the reader has to read. From `md` up each stays
// one line.
const ROW_LINE_SX = {
    whiteSpace: { xs: "normal", md: "nowrap" },
    overflow: "hidden",
    textOverflow: "ellipsis",
    overflowWrap: "anywhere",
} as const;
const DETAIL_LINE_SX = { ...ROW_LINE_SX, opacity: 0.7 } as const;
const IP_SX = { display: "inline-block", maxWidth: "100%", fontFamily: "monospace" } as const;

/** An own entry of `table` for a value read from a row's metadata, else nothing: a stray string
 *  such as "constructor" must not find a member of `Object.prototype`. */
const lookup = <T,>(table: Record<string, T>, key: unknown): T | undefined =>
    typeof key === "string" && Object.prototype.hasOwnProperty.call(table, key)
        ? table[key]
        : undefined;

/** What `metadata.via` of a `member.removed` row says happened. `group_link` is a removal from a
 *  project that a mention group's link caused; both removals are then worded by their scope. */
const MEMBER_WORDING: Record<string, "left" | "removed" | "accountDeleted"> = {
    left: "left",
    removed: "removed",
    group_link: "removed",
    account_deleted: "accountDeleted",
};
/** `metadata.scope` of a removal: what the person was removed from. */
const REMOVED_FROM: Record<string, "removedFromTeam" | "removedFromProject" | "removedFromChat"> =
    {
        team: "removedFromTeam",
        project: "removedFromProject",
        chat: "removedFromChat",
    };
/** The wording of a `member.removed` row, from its metadata; `undefined` for a row that says
 *  neither (an older one, or a kind this app does not know). A scope only means something for a
 *  removal: someone who left, or whose account was deleted, left the team whatever it says. */
const memberWordingOf = (metadata: SecurityEvent["metadata"] | undefined) => {
    const via = lookup(MEMBER_WORDING, metadata?.via);
    if (via !== "removed") return via;
    return lookup(REMOVED_FROM, metadata?.scope) ?? via;
};
/** `metadata.outcome` of an `mcp.destructive` row (genos-api: done, failed or refused). */
const OUTCOME_WORDING: Record<string, "done" | "failed" | "refused"> = {
    done: "done",
    failed: "failed",
    refused: "refused",
};

/**
 * One row of a security log: what happened, to whom, by whom, when, from
 * where, and through which surface. Shared by the team log (Developer) and a
 * person's own log (Account) so the two cannot describe an event differently.
 */
export const SecurityEventRow = ({
    event: e,
    targetName,
}: {
    event: SecurityEvent;
    /** What the row's target is called for this reader, when the row itself has no name for it
     *  (an archived project or group chat: the log keeps ids, never names, MIP-3023). */
    targetName?: string;
}) => {
    const { t, locale } = useTranslation(withSettings);
    const s = t.settings.developer.securityLog;

    // The server's English label covers an action added after this
    // client was built.
    const sourceLabel = (s.sources as Record<string, string>)[e.source] ?? e.source;
    const isAlert = e.action.startsWith("alert.");
    // `member.removed` is one event for a leave and a removal; the row says which in `metadata.via`
    // (MIP-3023). A row without it (an older one) keeps the wording that fits both.
    const memberWording = e.action === "member.removed" ? memberWordingOf(e.metadata) : undefined;
    const actionLabel = memberWording
        ? s.memberVariants[memberWording]
        : ((s.actions as Record<string, string>)[e.action] ?? e.actionLabel);
    // An AI app's delete request keeps whether it ran, failed or was held back (`outcome`): a
    // refused delete must not read like a done one.
    const outcome =
        e.action === "mcp.destructive" ? lookup(OUTCOME_WORDING, e.metadata?.outcome) : undefined;
    // A support row is worded by its source, never by the label it was stored with (the
    // operator's system user, MIP-3023).
    const actor = e.source === "operator" ? s.sources.operator : e.actorLabel || s.unknownActor;

    return (
        <Sheet
            color={isAlert ? "warning" : "neutral"}
            data-testid="security-event"
            sx={{ borderRadius: 8, p: 1.25, minWidth: 0 }}
            variant="soft"
        >
            <Stack alignItems="center" direction="row" spacing={1} sx={{ minWidth: 0 }}>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography level="title-sm" sx={ROW_LINE_SX}>
                        {actionLabel}
                        {(e.targetLabel || targetName) && (
                            <Typography component="span" level="body-sm" sx={{ opacity: 0.8 }}>
                                {/* Isolated: after an Arabic label that ends in "API", a
                                    left-to-right name would join it and swap places. */}{" "}
                                — <bdi>{e.targetLabel || targetName}</bdi>
                            </Typography>
                        )}
                        {outcome && (
                            <Typography component="span" level="body-sm" sx={{ opacity: 0.8 }}>
                                {" "}
                                · <bdi>{s.outcomes[outcome]}</bdi>
                            </Typography>
                        )}
                    </Typography>
                    <Typography level="body-xs" sx={DETAIL_LINE_SX}>
                        {/* Each value is its own bidi island: in Arabic a left-to-right
                            email and the date would otherwise mix into each other. */}
                        {fmtNodes(s.byWhen, {
                            actor: <bdi>{actor}</bdi>,
                            when: <bdi>{new Date(e.createdAt).toLocaleString(locale)}</bdi>,
                        })}
                        {e.ip && (
                            <>
                                {" "}
                                ·{" "}
                                {/* Left to right in every language, and one piece: it
                                    moves to the next line whole and breaks only when it
                                    is longer than a line (IPv6). */}
                                <Box component="span" dir="ltr" sx={IP_SX}>
                                    {e.ip}
                                </Box>
                            </>
                        )}
                    </Typography>
                </Box>
                <Chip size="sm" variant="soft">
                    {sourceLabel}
                </Chip>
            </Stack>
        </Sheet>
    );
};

const PROJECT_ROWS = new Set(["project.archived", "project.restored"]);
const CHANNEL_ROWS = new Set(["channel.archived", "channel.restored"]);

/** The project a row is about, from its target id; `null` for any other row. */
const projectOf = (e: SecurityEvent): number | null => {
    if (!PROJECT_ROWS.has(e.action) || e.targetLabel) return null;
    const id = Number(e.targetId);
    return e.targetId !== "" && Number.isInteger(id) ? id : null;
};

/**
 * What an archive row's project or group chat is called, for THIS reader (MIP-3023).
 *
 * The log never stores a name: a project can be hidden and a chat private, and the owner who
 * reads the log is not always a member of either. The row keeps the id; the name comes from what
 * the reader can already see, so one they cannot see stays unnamed and nothing new is exposed.
 *
 *  - a project: the reader's own project list with the archived ones (`includeArchived`), asked
 *    once, and only when a page of the log has such a row;
 *  - a group chat: the chat store the app already keeps (it holds archived chats too), no request.
 *
 * Whatever is not found (deleted, hidden, a failed request) is simply not named.
 */
const useArchiveRowNames = (events: SecurityEvent[], teamId: string) => {
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const [projectNames, setProjectNames] = useState<ReadonlyMap<number, string>>(new Map());

    // The projects the rows so far are about, sorted so the key changes only with the SET: one request
    // per change of it, never per render. One the list does not hold (deleted, or one the reader
    // cannot see) stays unnamed; the answer is the whole list, so every name in it is kept.
    const projectIds = useMemo(
        () =>
            [...new Set(events.map(projectOf).filter((id): id is number => id !== null))]
                .sort((a, b) => a - b)
                .join(","),
        [events]
    );
    useEffect(() => {
        const userId = localStorage.getItem("userId") ?? "";
        if (!projectIds || !userId) return;
        void loadTeamProjects({ teamId, userId }, getToken(), { includeArchived: true }).then(
            (list) => {
                if (!Array.isArray(list)) return;
                setProjectNames((prev) => {
                    const next = new Map(prev);
                    for (const p of list) {
                        if (typeof p?.projectId === "number" && p.projectName) {
                            next.set(p.projectId, p.projectName);
                        }
                    }
                    return next;
                });
            }
        );
    }, [projectIds, teamId, getToken, sessionKey]);

    const channels = useSyncExternalStore(
        channelService.subscribe,
        () => channelService.getSnapshot().channels,
        () => undefined
    );

    return useCallback(
        (e: SecurityEvent): string | undefined => {
            const project = projectOf(e);
            if (project !== null) return projectNames.get(project);
            if (CHANNEL_ROWS.has(e.action)) return channels?.get(e.targetId)?.title || undefined;
            return undefined;
        },
        [projectNames, channels]
    );
};

/**
 * Settings → Developer: the team's security log, for its owner.
 *
 * Hidden, not shown empty, for everyone else — the server answers 404
 * to editors and members alike, and the same `null` the team key list
 * uses keeps it out of their panel. A failure AFTER the first page is
 * the one error shown, because by then the owner knows the log exists.
 */
export const SecurityLogSection = ({ teamId }: Props) => {
    const { t } = useTranslation(withSettings);
    const { accessToken } = useAuth();
    const s = t.settings.developer.securityLog;

    // `null` = not the owner (or the first load failed): hidden.
    const [events, setEvents] = useState<SecurityEvent[] | null>(null);
    const [nextBefore, setNextBefore] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [moreFailed, setMoreFailed] = useState(false);

    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        let live = true;
        setEvents(null);
        setNextBefore(null);
        setMoreFailed(false);
        void listTeamSecurityEvents(getToken(), teamId).then((page) => {
            if (!live) return;
            setEvents(page ? page.events : null);
            setNextBefore(page ? page.nextBefore : null);
        });
        return () => {
            live = false;
        };
    }, [getToken, sessionKey, teamId]);

    const loadMore = useCallback(async () => {
        if (nextBefore === null) return;
        setBusy(true);
        setMoreFailed(false);
        const page = await listTeamSecurityEvents(accessToken, teamId, nextBefore);
        setBusy(false);
        if (!page) {
            setMoreFailed(true);
            return;
        }
        setEvents((prev) => [...(prev ?? []), ...page.events]);
        setNextBefore(page.nextBefore);
    }, [accessToken, teamId, nextBefore]);

    const nameOf = useArchiveRowNames(events ?? [], teamId);

    if (events === null) return null;

    return (
        <Stack spacing={1.5}>
            <Stack alignItems="center" direction="row" spacing={1}>
                <ShieldRoundedIcon sx={{ fontSize: 18 }} />
                <Typography level="title-md">{s.title}</Typography>
            </Stack>
            <Typography level="body-sm" sx={{ opacity: 0.75 }}>
                {s.blurb}
            </Typography>
            <LoadMoreList
                ariaLabel={s.title}
                emptyLabel={s.empty}
                endLabel={s.end}
                failed={moreFailed}
                failedLabel={s.loadFailed}
                getKey={(e) => e.id}
                hasMore={nextBefore !== null}
                items={events}
                itemSx={{ mb: 1 }}
                loading={busy}
                loadMoreLabel={s.loadMore}
                renderItem={(e) => <SecurityEventRow event={e} targetName={nameOf(e)} />}
                retryLabel={s.retry}
                shownLabel={(n) => fmt(s.shown, { n })}
                onLoadMore={loadMore}
            />
        </Stack>
    );
};
