import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
} from "react";
import { Box, Stack, Typography } from "@mui/joy";

import { MENTION_ICONS } from "../../../../../../components/editors/mentionIcons";
import {
    CHAT_PALETTE,
    mentionIconColor,
    NOTE_PALETTE,
    TASK_PALETTE,
    type MentionPalette,
} from "../../../../../../components/editors/mentionPalettes";
import { AppTooltip } from "../../../../../../components/ui/AppTooltip";
import { SkeletonLines } from "../../../../../../components/ui/feedback/Skeleton";
import { ViaAppIcon } from "../../../../../../components/ui/misc/ViaAppIcon";
import { useAuth } from "../../../../../../context/authState";
import { useUrlLinkModal } from "../../../../../../hooks/common/UrlLinkModalContext";
import { fmt, useTranslation, type Locale } from "../../../../../../i18n";
import { openAppUrl } from "../../../../../../services/notifications/openAppUrl";
import { g } from "../../../../../../theme/tokens";
import {
    loadChangeReads,
    type ChangeReadAnchor,
    type ChangeReadItem,
    type ChangeReads,
} from "../../../../services/loadChangeReads";
import type { ViaSource } from "../../../../utils/viaSource";

type Props = {
    /** The official-app mark the row earned (`source.app` is set). */
    source: ViaSource;
    taskId: number;
    activityId: number;
    /** The row's time, shown in the card. */
    at: string | null | undefined;
    /** Did the viewer make this change? Only then does the card list what the app read. */
    ownRow: boolean;
};

type Status = "idle" | "loading" | "ok" | "error";

type Line = {
    key: string;
    kind: "task" | "note" | "chat";
    path?: string;
    id?: string;
    label: string;
};

const PALETTES: Record<Line["kind"], MentionPalette> = {
    task: TASK_PALETTE,
    note: NOTE_PALETTE,
    chat: CHAT_PALETTE,
};

type CardMessages = {
    threadIn: string;
    thread: string;
    chat: string;
    untitled: string;
};

const lineOfItem = (item: ChangeReadItem, m: CardMessages, index: number): Line => {
    if (item.type === "task") {
        return {
            key: `task:${item.task_id}`,
            kind: "task",
            path: item.path,
            id: item.display_id,
            label: item.title,
        };
    }
    if (item.type === "note") {
        return {
            key: `note:${item.note_type}:${item.note_id}`,
            kind: "note",
            path: item.path,
            label: item.title || m.untitled,
        };
    }
    return {
        key: `thread:${item.chat_id}:${item.thread_id ?? index}`,
        kind: "chat",
        path: item.path,
        label: m.thread,
    };
};

const lineOfAnchor = (a: ChangeReadAnchor, m: CardMessages): Line => {
    if (a.anchor_type === "note") {
        return {
            key: `anchor:${a.anchor_id}`,
            kind: "note",
            path: a.path,
            label: a.title || m.untitled,
        };
    }
    if (a.anchor_type === "thread") {
        return {
            key: `anchor:thread:${a.anchor_id}`,
            kind: "chat",
            path: a.path,
            label: a.title ? fmt(m.threadIn, { name: a.title }) : m.thread,
        };
    }
    return {
        key: `anchor:chat:${a.anchor_id}`,
        kind: "chat",
        path: a.path,
        label: a.title || m.chat,
    };
};

const ICON_OF: Record<Line["kind"], keyof typeof MENTION_ICONS> = {
    task: "task",
    note: "note",
    chat: "chat",
};

const formatWhen = (iso: string | null | undefined, locale: Locale): string => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
};

const LinkList = ({
    lines,
    onOpen,
}: {
    lines: Line[];
    onOpen: (event: MouseEvent<HTMLAnchorElement>, path: string) => void;
}) => (
    <Box
        component="ul"
        sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: "2px", minWidth: 0 }}
    >
        {lines.map((line) => {
            const palette = PALETTES[line.kind];
            const color = mentionIconColor(palette);
            const Icon = MENTION_ICONS[ICON_OF[line.kind]];
            const text = (
                <>
                    {line.id && <b>{line.id} </b>}
                    {line.label}
                </>
            );
            return (
                <Box
                    key={line.key}
                    component="li"
                    sx={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "6px",
                        py: "4px",
                        px: "6px",
                        mx: "-6px",
                        borderRadius: g.radius.sm,
                        minWidth: 0,
                        fontSize: "13px",
                        lineHeight: "18px",
                    }}
                >
                    <Icon sx={{ fontSize: 16, mt: "1px", color, flex: "none" }} />
                    <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                        {line.path ? (
                            <Box
                                component="a"
                                href={line.path}
                                sx={{
                                    color,
                                    fontWeight: 600,
                                    textDecoration: "underline",
                                    textDecorationColor: palette.bgHover,
                                    textUnderlineOffset: "2px",
                                    "&:focus-visible": {
                                        outline: `2px solid ${g.focus}`,
                                        outlineOffset: "2px",
                                        borderRadius: g.radius.xs,
                                    },
                                }}
                                onClick={(e: MouseEvent<HTMLAnchorElement>) =>
                                    onOpen(e, line.path as string)
                                }
                            >
                                {text}
                            </Box>
                        ) : (
                            <Box component="span" sx={{ color, fontWeight: 600 }}>
                                {text}
                            </Box>
                        )}
                    </Box>
                </Box>
            );
        })}
    </Box>
);

/**
 * The AI app's mark on a history row, as a button that opens a small card: "why did my agent do
 * this?" (MIP-2833, variant A of the mock Ken approved). Drawn like the task hover card.
 *
 * The request goes out only when the card opens. For the viewer's own change the card lists what
 * the same session read just before it, and how many more it read earlier; for a teammate's change
 * it lists only the links already on the task, with no reads and no count (a session's reads are
 * private to the person whose app made them). Nothing to show, a request that failed and a server
 * with the switch off all read the same: the card is the plain tooltip text and nothing else.
 */
export const ChangeReadsMark = ({ source, taskId, activityId, at, ownRow }: Props) => {
    const { t, locale } = useTranslation();
    const { accessToken } = useAuth();
    const urlLinkModal = useUrlLinkModal();
    const v = t.tasks.activity.via;
    const card = v.card;
    const app = source.app;

    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState<Status>("idle");
    const [data, setData] = useState<ChangeReads | null>(null);
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const cardRef = useRef<HTMLDivElement | null>(null);
    const requested = useRef(false);

    const close = useCallback((restoreFocus: boolean) => {
        setOpen(false);
        if (restoreFocus) buttonRef.current?.focus();
    }, []);

    // Fetch when opened, once; a failed request is asked again on the next open. The answer is
    // kept even if the card is closed meanwhile.
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    useEffect(() => {
        if (!open || requested.current) return;
        requested.current = true;
        setStatus("loading");
        void loadChangeReads(taskId, activityId, accessToken).then((result) => {
            if (!mounted.current) return;
            if (result) {
                setData(result);
                setStatus("ok");
            } else {
                requested.current = false;
                setStatus("error");
            }
        });
    }, [open, taskId, activityId, accessToken]);

    // Keyboard: Enter opens, focus moves into the card so Tab reaches its links.
    useEffect(() => {
        if (open) cardRef.current?.focus();
    }, [open]);

    // A press outside the mark and the card closes it.
    useEffect(() => {
        if (!open) return;
        const onPress = (event: Event) => {
            const target = event.target as Node | null;
            if (
                target &&
                (buttonRef.current?.contains(target) || cardRef.current?.contains(target))
            ) {
                return;
            }
            setOpen(false);
        };
        document.addEventListener("mousedown", onPress);
        document.addEventListener("touchstart", onPress);
        return () => {
            document.removeEventListener("mousedown", onPress);
            document.removeEventListener("touchstart", onPress);
        };
    }, [open]);

    if (!app) return null;
    const appName = v.apps[app];
    const hint = source.name
        ? fmt(v.appHintNamed, { app: appName, name: source.name })
        : fmt(v.appHint, { app: appName });
    // The card says the plain sentence (as the mock); the tooltip keeps the name of the app.
    const cardHint = fmt(v.appHint, { app: appName });
    const title = fmt(v.viaApp, { app: appName });

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === "Escape") {
            event.stopPropagation();
            close(true);
        }
    };

    const onOpenLink = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        close(false);
        if (urlLinkModal) urlLinkModal.openModalByHref(path);
        else openAppUrl(path);
    };

    const readLines =
        ownRow && data ? data.read_before.map((item, i) => lineOfItem(item, card, i)) : [];
    const anchorLines = !ownRow && data ? data.anchors.map((a) => lineOfAnchor(a, card)) : [];
    const earlier = ownRow && data && readLines.length > 0 ? data.earlier_in_session : 0;
    const when = formatWhen(at, locale);

    const cardNode = (
        <Stack
            ref={cardRef}
            aria-label={title}
            data-change-reads-card=""
            role="dialog"
            spacing={1}
            tabIndex={-1}
            sx={{
                width: "min(calc(100vw - 24px), 320px)",
                p: "10px",
                bgcolor: g.surface.raised,
                border: `1px solid ${g.border.default}`,
                borderRadius: g.radius.md,
                boxShadow: g.shadow.md,
                outline: "none",
            }}
            onKeyDown={onKeyDown}
        >
            <Stack alignItems="center" direction="row" flexWrap="wrap" spacing={0.75}>
                <ViaAppIcon app={app} label={title} size={16} />
                <Typography level="body-sm" sx={{ color: g.text.primary, fontWeight: 600 }}>
                    {title}
                </Typography>
                {when && (
                    <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                        · {when}
                    </Typography>
                )}
            </Stack>
            <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                {cardHint}
            </Typography>
            {status === "loading" && <SkeletonLines lines={2} />}
            {status === "ok" && readLines.length > 0 && (
                <>
                    <Divider />
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {card.before}
                    </Typography>
                    <LinkList lines={readLines} onOpen={onOpenLink} />
                    {earlier > 0 && (
                        <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                            {fmt(earlier === 1 ? card.earlierOne : card.earlierMany, {
                                count: earlier,
                            })}
                        </Typography>
                    )}
                    <Divider />
                    <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                        {card.onlyYou}
                    </Typography>
                </>
            )}
            {status === "ok" && anchorLines.length > 0 && (
                <>
                    <Divider />
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {card.onThisTask}
                    </Typography>
                    <LinkList lines={anchorLines} onOpen={onOpenLink} />
                </>
            )}
        </Stack>
    );

    // The card is the app's hover-card surface (AppTooltip, no chip) held open by a click, so the
    // popup layering, placement and theme are the ones every other card already has.
    return (
        <AppTooltip
            maxWidth="none"
            open={open}
            placement="bottom-end"
            size="sm"
            surface="none"
            title={cardNode}
            viewportPadding={12}
            disableHoverListener
        >
            <Box component="span" sx={{ display: "inline-flex", lineHeight: 0 }}>
                <AppTooltip size="sm" suppressed={open} title={hint}>
                    <Box
                        ref={buttonRef}
                        aria-expanded={open}
                        aria-haspopup="dialog"
                        aria-label={title}
                        component="button"
                        data-change-reads-mark=""
                        type="button"
                        sx={{
                            position: "relative",
                            display: "inline-flex",
                            flex: "none",
                            p: 0,
                            m: 0,
                            border: 0,
                            background: "none",
                            borderRadius: g.radius.full,
                            cursor: "pointer",
                            lineHeight: 0,
                            "&:focus-visible": {
                                outline: `2px solid ${g.focus}`,
                                outlineOffset: "2px",
                            },
                            // A finger needs 44px: reach around the mark without making the row taller.
                            "@media (pointer: coarse)": {
                                "&::after": {
                                    content: '""',
                                    position: "absolute",
                                    top: "50%",
                                    left: "50%",
                                    width: 44,
                                    height: 44,
                                    transform: "translate(-50%, -50%)",
                                },
                            },
                        }}
                        onClick={() => setOpen((o) => !o)}
                        onKeyDown={onKeyDown}
                    >
                        <ViaAppIcon app={app} label={title} size={16} />
                    </Box>
                </AppTooltip>
            </Box>
        </AppTooltip>
    );
};

const Divider = () => <Box sx={{ height: "1px", bgcolor: g.border.subtle, mx: "-10px" }} />;
