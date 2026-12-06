import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import VideoCameraFrontRoundedIcon from "@mui/icons-material/VideoCameraFrontRounded";
import { Alert, Box, Button, ButtonGroup, Chip, IconButton, Stack, Typography } from "@mui/joy";
import { useTheme } from "@mui/joy/styles";
import dayjs, { Dayjs } from "dayjs";

import { EmptyState } from "../../../components/ui/feedback/EmptyState";
import { ErrorState } from "../../../components/ui/feedback/ErrorState";
import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { useAuth } from "../../../context/authState";
import { useCalendarViewPreference } from "../../../hooks/common/useCalendarViewPreference";
import { useIsMobile } from "../../../hooks/common/useIsMobile";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { useTranslation } from "../../../i18n";
import { CalendarEventModal } from "../../integrations/components/CalendarEventModal";
import { ReconnectGoogleCalendarButton } from "../../integrations/components/ReconnectGoogleCalendarButton";
import {
    CalendarEvent,
    listEventsAggregate,
    sourceKey,
} from "../../integrations/services/calendar";
import {
    findGoogleConnections,
    hasAnyCalendarScope,
    listConnections,
    type Connection,
    type ConnectionsResponse,
} from "../../integrations/services/connections";
import { redirectToOAuthConnect } from "../../integrations/services/oauth";
import { eventToFormInitial } from "../../integrations/utils/eventFormInitial";
import { onCalendarChanged, type CalendarChange } from "../calendarChanges";
import { isWritableCalendar, useCalendarSources } from "../hooks/useCalendarSources";
import { useStickyPeriodScroll } from "../hooks/useStickyPeriodScroll";
import { eventLabel } from "../utils/eventLabel";
import {
    CalendarView,
    formatCalendarDate,
    formatCalendarRange,
    visibleRange,
} from "../utils/monthGrid";
import { isMultiDaySpan } from "../utils/multiDay";
import { resolveCalendarId } from "../utils/primaryCalendar";
import { CalendarSourcePicker } from "./CalendarSourcePicker";
import { MonthView } from "./MonthView";
import { TimelineView } from "./TimelineView";

interface CalendarModalProps {
    open: boolean;
    onClose: () => void;
}

const dayKey = (d: Dayjs): string => d.format("YYYY-MM-DD");

const eventStart = (e: CalendarEvent): Dayjs | null => {
    const raw = e.start?.dateTime || e.start?.date;
    if (!raw) return null;
    const d = dayjs(raw);
    return d.isValid() ? d : null;
};

const eventEndInclusive = (e: CalendarEvent): Dayjs | null => {
    if (e.end?.dateTime) {
        const d = dayjs(e.end.dateTime);
        return d.isValid() ? d : null;
    }
    if (e.end?.date) {
        const d = dayjs(e.end.date).subtract(1, "day");
        return d.isValid() ? d : null;
    }
    return null;
};

/** Bucket events into the days they intersect. Out-of-range events are
 *  silently dropped.
 *
 *  `skipSpans` excludes multi-day all-day events, which MonthView draws
 *  as one continuous bar instead of a chip per day. Without it the same
 *  event renders TWICE on every day it covers — once as the bar, once
 *  as a chip.
 *
 *  Both variants are needed: the grid wants chips-only, while the "+N
 *  more" popover is "everything on this day" and must still list the
 *  spans. */
const groupEventsByDay = (
    events: CalendarEvent[],
    from: Dayjs,
    to: Dayjs,
    { skipSpans }: { skipSpans: boolean }
): Record<string, CalendarEvent[]> => {
    const out: Record<string, CalendarEvent[]> = {};
    for (const e of events) {
        if (skipSpans && isMultiDaySpan(e)) continue;
        const start = eventStart(e);
        if (!start) continue;
        const end = eventEndInclusive(e) ?? start;
        const lo = start.isBefore(from) ? from : start;
        const hi = end.isAfter(to) ? to : end;
        let cursor = lo.startOf("day");
        const stop = hi.startOf("day");
        while (!cursor.isAfter(stop)) {
            const key = dayKey(cursor);
            (out[key] ??= []).push(e);
            cursor = cursor.add(1, "day");
        }
    }
    return out;
};

interface ModalInitial {
    account_id?: string;
    /** Master id when the event is one occurrence of a series. */
    recurring_event_id?: string;
    add_meet?: boolean;
    all_day?: boolean;
    attendees?: Array<{ email: string; displayName?: string }>;
    calendar_id?: string;
    description?: string;
    end?: string;
    start?: string;
    summary?: string;
}

export const CalendarModal = ({ open, onClose }: CalendarModalProps) => {
    const { accessToken } = useAuth();
    const { t, locale } = useTranslation();
    const theme = useTheme();
    const isMobile = useIsMobile();

    // View persisted to localStorage so reopening the modal lands
    // on whatever granularity the user was last using. Anchor is
    // intentionally NOT persisted — the user expects "Today" each
    // time they reopen, not the calendar window from last week.
    const [view, setView] = useCalendarViewPreference();
    // Anchor semantics depend on view: start-of-month for Month,
    // any day inside the visible window for Week (snapped via
    // `visibleRange`), the specific day for Day / 3-day.
    const [anchor, setAnchor] = useState<Dayjs>(() => dayjs().startOf("day"));
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // The events request itself failed (not a per-source problem, which arrives as
    // `failed_sources`): the grid is empty because nothing loaded, not because the
    // month is free.
    const [eventsFailed, setEventsFailed] = useState(false);
    const [needsConnect, setNeedsConnect] = useState(false);
    // The "which accounts are connected" probe itself failed. That is NOT "no Google
    // account": it used to read as one and offer "Connect Google" (MIP-1305).
    const [connectionsFailed, setConnectionsFailed] = useState(false);
    const [probeAttempt, setProbeAttempt] = useState(0);
    const [needsScope, setNeedsScope] = useState(false);
    // Google accounts the user has connected. Held so per-account
    // failures can be reported by email rather than by opaque id.
    const [googleAccounts, setGoogleAccounts] = useState<Connection[]>([]);
    // Sources whose fetch failed while others succeeded. Rendered as a
    // banner ABOVE a still-populated grid: with two accounts overlaid,
    // a dead refresh token on the personal one must not hide the work
    // calendar. This is why the state is a list rather than the single
    // `needsReconnect` boolean it replaced.
    const [failedSourceKeys, setFailedSourceKeys] = useState<
        Array<{ accountId: string; reason: string }>
    >([]);

    const sources = useCalendarSources(accessToken, open && !needsConnect && !connectionsFailed);
    const { selectedSources, colorBySource, calendars } = sources;

    // Per-(view, range-start, selection) cache. Switching views or
    // paging back to a previously-viewed window doesn't refetch.
    // Cleared on close so re-opening pulls fresh.
    // Failures are cached ALONGSIDE the items, not separately: a cache
    // hit returns early, so keeping them apart left the banner showing
    // failures from whichever window was fetched last while the user
    // paged back to a healthy one.
    // `keys` are the sources the window was fetched for (their `sourceKey`s), so a change to one source
    // can drop exactly the windows that hold it (`onCalendarChanged` below).
    const cacheRef = useRef<
        Map<
            string,
            {
                items: CalendarEvent[];
                failed: Array<{ accountId: string; reason: string }>;
                keys: string[];
            }
        >
    >(new Map());
    const [events, setEvents] = useState<CalendarEvent[]>([]);

    const [popoverDayKey, setPopoverDayKey] = useState<string | null>(null);
    const [eventModalOpen, setEventModalOpen] = useState(false);
    const [eventModalInitial, setEventModalInitial] = useState<ModalInitial | undefined>(
        undefined
    );
    const [editingEventId, setEditingEventId] = useState<string | undefined>(undefined);

    const range = useMemo(() => visibleRange(view, anchor, 0), [view, anchor]);

    // The selection is part of the cache identity — ticking another
    // calendar has to invalidate the window the user is looking at, or
    // they'd toggle a calendar on and see no change. Sorted so a
    // reordering of the same set stays one cache entry.
    const selectionFingerprint = useMemo(
        () =>
            selectedSources
                .map((s) => sourceKey(s.accountId, s.calendarId))
                .sort()
                .join("|"),
        [selectedSources]
    );
    const cacheKey = useMemo(
        () => `${view}:${range.start.toISOString()}:${selectionFingerprint}`,
        [view, range.start, selectionFingerprint]
    );

    // Chips only — multi-day spans are drawn as bars by MonthView.
    const eventsByDay = useMemo(
        () =>
            view === "month"
                ? groupEventsByDay(events, range.start, range.end, { skipSpans: true })
                : ({} as Record<string, CalendarEvent[]>),
        [events, view, range.start, range.end]
    );

    // Everything covering each day, spans included. Drives the "+N more"
    // popover, which promises "everything on this day" — a multi-day
    // event must still be reachable there even though the grid shows it
    // as a bar rather than a chip.
    const allEventsByDay = useMemo(
        () =>
            view === "month"
                ? groupEventsByDay(events, range.start, range.end, { skipSpans: false })
                : ({} as Record<string, CalendarEvent[]>),
        [events, view, range.start, range.end]
    );

    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        if (!open) return;
        if (!getToken()) {
            setNeedsConnect(true);
            setNeedsScope(false);
            return;
        }
        let cancelled = false;
        setNeedsConnect(false);
        setNeedsScope(false);
        setConnectionsFailed(false);
        void (async () => {
            const res: ConnectionsResponse | null = await listConnections(getToken()!);
            if (cancelled) return;
            if (res === null) {
                setConnectionsFailed(true);
                return;
            }
            const google = findGoogleConnections(res);
            setGoogleAccounts(google);
            if (google.length === 0) {
                setNeedsConnect(true);
                return;
            }
            // "Some account can read calendars", not "every account
            // can": one unscoped account shouldn't present as though
            // Calendar is unavailable when another one works.
            if (!hasAnyCalendarScope(google)) {
                setNeedsScope(true);
                return;
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [open, getToken, sessionKey, probeAttempt]);

    // The latest read: an answer that arrives after a newer one was asked for (the agent changed an
    // event while a window was still loading, or the person paged on) is not shown or cached.
    const fetchSeq = useRef(0);
    const fetchEvents = useCallback(
        async (key: string, useCache: boolean) => {
            if (!accessToken) return;
            const mine = ++fetchSeq.current;
            if (useCache) {
                const cached = cacheRef.current.get(key);
                if (cached) {
                    setEvents(cached.items);
                    setFailedSourceKeys(cached.failed);
                    // What an earlier window's read left behind (its message, its "could not load")
                    // is not about this one, which loaded: only a window that loaded is ever cached.
                    setError(null);
                    setEventsFailed(false);
                    // A read for another window may still be out; it is no longer the one shown.
                    setLoading(false);
                    return;
                }
            }
            setLoading(true);
            setError(null);
            setEventsFailed(false);
            const res = await listEventsAggregate(
                accessToken,
                {
                    from: range.start.toISOString(),
                    to: range.end.toISOString(),
                    sources: selectedSources,
                },
                setError
            );
            if (mine !== fetchSeq.current) return;
            setLoading(false);
            setEventsFailed(res === null);
            if (!res || typeof res === "string") {
                // Endpoint-level failure. `listEventsAggregate` already
                // surfaced the message; per-source problems arrive via
                // `failed_sources` instead and are handled below.
                return;
            }
            const items = res.items || [];
            const failed = res.failed_sources.map((f) => ({
                accountId: f.account_id,
                reason: f.reason,
            }));
            cacheRef.current.set(key, {
                items,
                failed,
                keys: selectedSources.map((src) => sourceKey(src.accountId, src.calendarId)),
            });
            setEvents(items);
            setFailedSourceKeys(failed);
        },
        [accessToken, range.start, range.end, selectedSources]
    );

    useEffect(() => {
        if (!open || !getToken() || needsConnect || needsScope) return;
        // Wait for the calendar list before the first fetch: firing with
        // an empty selection would ask the server for nothing and cache
        // an empty result against this window.
        if (!sources.loaded) return;
        let cancelled = false;
        void (async () => {
            if (cancelled) return;
            await fetchEvents(cacheKey, true);
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, getToken, sessionKey, needsConnect, needsScope, cacheKey, sources.loaded]);

    useEffect(() => {
        if (!open) {
            cacheRef.current.clear();
            setEvents([]);
            setPopoverDayKey(null);
            setError(null);
            setEventsFailed(false);
            setFailedSourceKeys([]);
            // Reset the anchor (so the user always reopens onto
            // "today") but preserve the view — the view is the
            // user's persistent preference (see
            // `useCalendarViewPreference`) and reopening should
            // land them on the same granularity they left.
            setAnchor(dayjs().startOf("day"));
        }
    }, [open]);

    const refreshCurrent = useCallback(() => {
        cacheRef.current.delete(cacheKey);
        void fetchEvents(cacheKey, false);
    }, [cacheKey, fetchEvents]);

    // An event of one source changed outside this grid: an approved agent write, or the dialog an
    // agent chip opened (MIP-1059). Drop every window fetched for that source, and read the one on
    // screen again when its selection holds it. Membership is exact (`keys`), never a substring of the
    // selection's fingerprint: a source key holds `:` and calendar ids hold `@` and `.`. Held in a ref
    // so the listener is subscribed once while the grid is open and always acts on the latest state.
    const onChangeRef = useRef<(change: CalendarChange) => void>(() => undefined);
    onChangeRef.current = (change) => {
        const key = sourceKey(
            change.accountId,
            resolveCalendarId(calendars, change.accountId, change.calendarId)
        );
        for (const [windowKey, entry] of cacheRef.current) {
            if (entry.keys.includes(key)) cacheRef.current.delete(windowKey);
        }
        if (selectedSources.some((src) => sourceKey(src.accountId, src.calendarId) === key)) {
            void fetchEvents(cacheKey, false);
        }
    };
    useEffect(() => {
        if (!open) return;
        return onCalendarChanged((change) => onChangeRef.current(change));
    }, [open]);

    const showGrid = !needsConnect && !needsScope;
    // The calendar list never loaded: there is no grid to draw yet, only Retry.
    const listFailedEmpty =
        connectionsFailed || (sources.failed && sources.calendars.length === 0);
    const retryList = connectionsFailed ? () => setProbeAttempt((n) => n + 1) : sources.reload;

    const stepBackward = () => {
        if (view === "month") setAnchor(anchor.subtract(1, "month"));
        else if (view === "week") setAnchor(anchor.subtract(7, "day"));
        else if (view === "3day") setAnchor(anchor.subtract(3, "day"));
        else setAnchor(anchor.subtract(1, "day"));
    };
    const stepForward = () => {
        if (view === "month") setAnchor(anchor.add(1, "month"));
        else if (view === "week") setAnchor(anchor.add(7, "day"));
        else if (view === "3day") setAnchor(anchor.add(3, "day"));
        else setAnchor(anchor.add(1, "day"));
    };
    const jumpToday = () => setAnchor(dayjs().startOf(view === "month" ? "month" : "day"));

    // Horizontal scroll pages through periods, using the same steppers
    // as the chevrons so Month/Week/3-day/Day all move by their own
    // unit. Deliberately "sticky" — see `utils/stickyScroll` for why a
    // raw wheel-to-step mapping is unusable on a trackpad.
    const gridScrollRef = useStickyPeriodScroll<HTMLDivElement>({
        onPrev: stepBackward,
        onNext: stepForward,
        enabled: showGrid,
    });

    const headerTitle = useMemo(() => {
        if (view === "month")
            return formatCalendarDate(anchor, locale, { month: "long", year: "numeric" });
        if (view === "day")
            return formatCalendarDate(anchor, locale, {
                month: "long",
                day: "numeric",
                year: "numeric",
            });
        // Compact range labels: same month "May 19 – 25, 2026", crossing months
        // "Apr 28 – May 4, 2026", in the app's language. Year always at the end so the user
        // keeps their place when paging.
        return formatCalendarRange(range.start, range.end, locale);
    }, [view, anchor, range.start, range.end, locale]);

    /** Default target for a newly created event: the first SELECTED
     *  calendar the user can actually write to. Picking a read-only
     *  shared calendar here would fail at save time with a 403, and
     *  falling back to the account default would silently file the
     *  event somewhere the user isn't looking. */
    const defaultCreateTarget = useMemo(() => {
        const writable = calendars.find(
            (c) => sources.selectedKeys.has(sourceKey(c.account_id, c.id)) && isWritableCalendar(c)
        );
        return writable
            ? { account_id: writable.account_id, calendar_id: writable.id }
            : undefined;
    }, [calendars, sources.selectedKeys]);

    const openCreateOn = (day: Dayjs) => {
        const at9 = day.hour(9).minute(0).second(0).millisecond(0);
        const at10 = at9.add(1, "hour");
        setEditingEventId(undefined);
        setEventModalInitial({
            ...defaultCreateTarget,
            end: at10.toISOString(),
            start: at9.toISOString(),
        });
        setEventModalOpen(true);
    };

    const openCreateAt = (start: Dayjs) => {
        const end = start.add(1, "hour");
        setEditingEventId(undefined);
        setEventModalInitial({
            ...defaultCreateTarget,
            end: end.toISOString(),
            start: start.toISOString(),
        });
        setEventModalOpen(true);
    };

    const openEdit = (e: CalendarEvent) => {
        setEditingEventId(e.id);
        // The event's origin, all-day shape, series master and guests carry through to the edit dialog
        // (`eventToFormInitial`): without the account an edit on a second account is sent to the
        // default one and 404s.
        setEventModalInitial(eventToFormInitial(e));
        setEventModalOpen(true);
    };

    const viewButton = (target: CalendarView, label: string) => (
        <Button
            key={target}
            aria-pressed={view === target}
            size="sm"
            variant={view === target ? "solid" : "outlined"}
            onClick={() => setView(target)}
        >
            {label}
        </Button>
    );

    const startConnectFlow = useCallback(() => {
        if (!accessToken) return;
        void redirectToOAuthConnect("google", accessToken, undefined, () => undefined);
    }, [accessToken]);

    // Per-account failures, de-duplicated and resolved to an email so
    // the banner can name which account needs attention.
    const accountIssues = useMemo(() => {
        const emailById = new Map(googleAccounts.map((a) => [a.id, a.label]));
        const seen = new Map<string, string>();
        for (const f of failedSourceKeys) {
            if (!seen.has(f.accountId)) seen.set(f.accountId, f.reason);
        }
        for (const f of sources.failedAccounts) {
            if (!seen.has(f.account_id)) seen.set(f.account_id, String(f.reason));
        }
        return [...seen.entries()].map(([accountId, reason]) => ({
            accountId,
            reason,
            email: emailById.get(accountId) ?? t.calendar.sources.unknownAccount,
        }));
    }, [failedSourceKeys, sources.failedAccounts, googleAccounts, t]);

    return (
        // The day popover and the event editor are dialogs of their own, rendered
        // from inside this one; all three sit on Joy's modal layer, later ones on top.
        <ModalFrame
            open={open}
            size="app"
            title={t.calendar.title}
            zIndex={theme.zIndex.modal}
            fillBody
            flush
            fullScreenOnMobile
            onClose={onClose}
        >
            {/* The calendar is dense: tighter side padding than the frame's 20px on a phone. */}
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    minHeight: 0,
                    px: { xs: 1, md: 2.5 },
                    pb: { xs: 1, md: 2 },
                }}
            >
                <Stack spacing={isMobile ? 1 : 0} sx={{ mb: { xs: 1, md: 1.5 }, flexShrink: 0 }}>
                    {/* Nav row: prev / title / next / today / views.
                        On mobile this is its own row so the view
                        buttons below don't fight the title for width. */}
                    <Stack
                        alignItems="center"
                        direction="row"
                        spacing={0.5}
                        sx={{ flexWrap: "nowrap", minWidth: 0 }}
                    >
                        <IconButton
                            aria-label={t.calendar.prev}
                            size="sm"
                            variant="plain"
                            onClick={stepBackward}
                        >
                            <ChevronLeftRoundedIcon />
                        </IconButton>
                        <Typography
                            level={isMobile ? "title-sm" : "title-lg"}
                            sx={{
                                flex: 1,
                                minWidth: 0,
                                textAlign: "center",
                                // Desktop keeps a readable floor so the
                                // chevrons don't collapse onto the title;
                                // mobile lets it shrink and ellipsize.
                                ...(isMobile
                                    ? {
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                          whiteSpace: "nowrap",
                                      }
                                    : { minWidth: 180 }),
                            }}
                        >
                            {headerTitle}
                        </Typography>
                        <IconButton
                            aria-label={t.calendar.next}
                            size="sm"
                            variant="plain"
                            onClick={stepForward}
                        >
                            <ChevronRightRoundedIcon />
                        </IconButton>
                        <Button size="sm" variant="outlined" onClick={jumpToday}>
                            {t.calendar.today}
                        </Button>
                        {!isMobile && <Box sx={{ flex: 1 }} />}
                        {!isMobile && (
                            <ButtonGroup size="sm" variant="outlined">
                                {viewButton("month", t.calendar.views.month)}
                                {viewButton("week", t.calendar.views.week)}
                                {viewButton("3day", t.calendar.views.threeDay)}
                                {viewButton("day", t.calendar.views.day)}
                            </ButtonGroup>
                        )}
                        {loading && <Spinner />}
                    </Stack>
                    {/* View tabs on their own row on mobile — four
                        equal segments across the full width so none
                        get clipped by the title/chevrons above. */}
                    {isMobile && (
                        <ButtonGroup
                            size="sm"
                            sx={{ width: "100%", "& > button": { flex: 1 } }}
                            variant="outlined"
                        >
                            {viewButton("month", t.calendar.views.month)}
                            {viewButton("week", t.calendar.views.week)}
                            {viewButton("3day", t.calendar.views.threeDay)}
                            {viewButton("day", t.calendar.views.day)}
                        </ButtonGroup>
                    )}
                </Stack>

                {showGrid && (eventsFailed || (sources.failed && !listFailedEmpty)) ? (
                    <Box sx={{ mb: 1.5, flexShrink: 0 }}>
                        <ErrorState
                            data-error={sources.failed ? "calendar-sources" : "calendar-events"}
                            size="xs"
                            title={
                                sources.failed
                                    ? t.calendar.sources.loadFailed
                                    : t.calendar.eventsLoadFailed
                            }
                            onRetry={sources.failed ? sources.reload : refreshCurrent}
                        />
                    </Box>
                ) : (
                    error && (
                        <Alert color="danger" sx={{ mb: 1.5, flexShrink: 0 }}>
                            {error}
                        </Alert>
                    )
                )}

                {needsConnect && accessToken && (
                    <Alert color="primary" sx={{ mb: 1.5, flexShrink: 0 }}>
                        <Stack
                            alignItems="center"
                            direction="row"
                            spacing={1.5}
                            sx={{ width: "100%" }}
                        >
                            <Box sx={{ flex: 1 }}>{t.calendar.connectPrompt}</Box>
                            <Button size="sm" onClick={startConnectFlow}>
                                {t.calendar.connectButton}
                            </Button>
                        </Stack>
                    </Alert>
                )}

                {needsScope && accessToken && (
                    <Alert color="warning" sx={{ mb: 1.5, flexShrink: 0 }}>
                        <Stack
                            alignItems="center"
                            direction="row"
                            spacing={1.5}
                            sx={{ width: "100%" }}
                        >
                            <Box sx={{ flex: 1 }}>{t.calendar.scopePrompt}</Box>
                            <Button size="sm" onClick={startConnectFlow}>
                                {t.calendar.grantButton}
                            </Button>
                        </Stack>
                    </Alert>
                )}

                {/* Per-account trouble. Deliberately rendered ALONGSIDE
                    the grid, not instead of it: the whole point of the
                    multi-account view is that one broken account leaves
                    the others readable. */}
                {showGrid && accessToken && accountIssues.length > 0 && (
                    <Alert color="warning" sx={{ mb: 1.5, flexShrink: 0 }}>
                        <Stack spacing={0.5} sx={{ width: "100%" }}>
                            {accountIssues.map((issue) => (
                                <Stack
                                    key={issue.accountId}
                                    alignItems="center"
                                    direction="row"
                                    spacing={1.5}
                                    sx={{ width: "100%" }}
                                >
                                    <Box sx={{ flex: 1 }}>
                                        {issue.reason === "calendar_scope_missing"
                                            ? t.calendar.sources.accountScopeNeeded.replace(
                                                  "{email}",
                                                  issue.email
                                              )
                                            : issue.reason === "google_reauth_required"
                                              ? t.calendar.sources.accountReauthNeeded.replace(
                                                    "{email}",
                                                    issue.email
                                                )
                                              : t.calendar.sources.partialFailure}
                                    </Box>
                                    {(issue.reason === "google_reauth_required" ||
                                        issue.reason === "calendar_scope_missing") && (
                                        <ReconnectGoogleCalendarButton
                                            accessToken={accessToken}
                                            label={t.calendar.reconnectButton}
                                            size="sm"
                                        />
                                    )}
                                </Stack>
                            ))}
                        </Stack>
                    </Alert>
                )}

                {showGrid && listFailedEmpty && (
                    <ErrorState
                        data-error="calendar-sources"
                        title={t.calendar.sources.loadFailed}
                        fill
                        onRetry={retryList}
                    />
                )}

                {showGrid && !listFailedEmpty && (
                    <Stack
                        // Mobile: source strip on top, grid below.
                        // Desktop: side rail + grid (original layout).
                        direction={isMobile ? "column" : "row"}
                        spacing={isMobile ? 1 : 1.5}
                        sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}
                    >
                        <CalendarSourcePicker
                            calendars={sources.calendars}
                            colorBySource={colorBySource}
                            layout={isMobile ? "strip" : "rail"}
                            loading={sources.loading}
                            selectedKeys={sources.selectedKeys}
                            onAddAccount={startConnectFlow}
                            onToggle={sources.toggleSource}
                            onToggleAccount={sources.setAccountSelected}
                        />
                        <Box
                            ref={gridScrollRef}
                            sx={{
                                flex: 1,
                                minWidth: 0,
                                minHeight: 0,
                                display: "flex",
                                flexDirection: "column",
                                // The sticky-scroll handler owns
                                // horizontal gestures here; keeping the
                                // pane non-scrollable sideways means
                                // there is nothing for it to fight.
                                overflowX: "hidden",
                            }}
                        >
                            {selectedSources.length === 0 && sources.loaded ? (
                                <EmptyState
                                    body={t.calendar.sources.emptySelection}
                                    data-empty="calendar-sources"
                                    fill
                                />
                            ) : view === "month" ? (
                                <MonthView
                                    busyLabel={t.calendar.busy}
                                    colorBySource={colorBySource}
                                    events={events}
                                    eventsByDay={eventsByDay}
                                    focused={anchor.startOf("month")}
                                    freeBusySources={sources.freeBusySources}
                                    onCellClick={openCreateOn}
                                    onEventClick={openEdit}
                                    onNavigateToDay={(day) => setAnchor(day.startOf("month"))}
                                    onShowMore={setPopoverDayKey}
                                />
                            ) : (
                                <TimelineView
                                    anchor={anchor}
                                    busyLabel={t.calendar.busy}
                                    colorBySource={colorBySource}
                                    events={events}
                                    freeBusySources={sources.freeBusySources}
                                    view={view}
                                    onCreateAt={openCreateAt}
                                    onEventClick={openEdit}
                                />
                            )}
                        </Box>
                    </Stack>
                )}

                {/* +N more popover — only meaningful in Month view
                    since timeline views show every event already. */}
                <ModalFrame
                    open={popoverDayKey !== null}
                    size="sm"
                    zIndex={theme.zIndex.modal}
                    title={
                        popoverDayKey
                            ? formatCalendarDate(dayjs(popoverDayKey), locale, {
                                  month: "long",
                                  day: "numeric",
                              })
                            : ""
                    }
                    onClose={() => setPopoverDayKey(null)}
                >
                    <Stack spacing={0.5}>
                        {(popoverDayKey ? (allEventsByDay[popoverDayKey] ?? []) : []).map(
                            (e, idx) => {
                                const color = e._source
                                    ? colorBySource[
                                          sourceKey(e._source.account_id, e._source.calendar_id)
                                      ]
                                    : undefined;
                                return (
                                    <Chip
                                        key={`${e.id}-${idx}`}
                                        size="md"
                                        variant="soft"
                                        startDecorator={
                                            e.hangoutLink ? (
                                                <VideoCameraFrontRoundedIcon
                                                    sx={{ fontSize: 14 }}
                                                />
                                            ) : undefined
                                        }
                                        sx={{
                                            cursor: "pointer",
                                            justifyContent: "flex-start",
                                            // Colored left rule ties the row
                                            // back to its calendar in the rail.
                                            borderLeft: color ? `3px solid ${color}` : undefined,
                                        }}
                                        onClick={() => {
                                            setPopoverDayKey(null);
                                            openEdit(e);
                                        }}
                                    >
                                        {eventLabel(e, sources.freeBusySources, t.calendar.busy)}
                                    </Chip>
                                );
                            }
                        )}
                        {/* A day that has events can still be given another, and a keyboard
                            has no blank cell to click: the same create the cell opens. */}
                        {popoverDayKey && (
                            <Button
                                size="sm"
                                sx={{ alignSelf: "flex-start" }}
                                variant="plain"
                                onClick={() => {
                                    const day = dayjs(popoverDayKey);
                                    setPopoverDayKey(null);
                                    openCreateOn(day);
                                }}
                            >
                                {t.calendar.event.newTitle}
                            </Button>
                        )}
                    </Stack>
                </ModalFrame>

                {accessToken && (
                    <CalendarEventModal
                        accessToken={accessToken}
                        calendars={sources.calendars}
                        editingEventId={editingEventId}
                        initial={eventModalInitial}
                        open={eventModalOpen}
                        closeForAsk={() => {
                            // "Ask Genos about this event": the event dialog and the calendar close, so the
                            // ask (which opens above them) gets the focus (MIP-1059).
                            setEventModalOpen(false);
                            onClose();
                        }}
                        onClose={() => setEventModalOpen(false)}
                        onError={setError}
                        onDeleted={() => {
                            refreshCurrent();
                        }}
                        onSaved={() => {
                            refreshCurrent();
                        }}
                    />
                )}
            </Box>
        </ModalFrame>
    );
};
