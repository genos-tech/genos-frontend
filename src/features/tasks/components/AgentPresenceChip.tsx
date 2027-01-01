import { useEffect, useRef, useState } from "react";
import HubRoundedIcon from "@mui/icons-material/HubRounded";
import { Box, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { ViaAppIcon } from "../../../components/ui/misc/ViaAppIcon";
import { useOptionalAccessToken } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { g, rem } from "../../../theme/tokens";
import { useAgentPresence } from "../hooks/useAgentPresence";
import { useTaskAgentPresence } from "../services/agentPresenceStore";
import { minutesAgo, presenceOpacity, type AgentPresence } from "../utils/agentPresence";

type AgentPresenceChipProps = {
    /** The task whose sessions to show: read through one shared batch request per list. */
    taskId: number | string | null | undefined;
    /** The task detail's own `agentsRecentlyOnIt`, shown until the batch answer comes. */
    fallback?: unknown;
    /** Diameter of one app mark. Default 16. */
    size?: number;
};

const MAX_SHOWN = 2;

/**
 * A small mark that an AI agent worked on this task in the last minutes (MIP-3284).
 *
 * A hint, not a lock, and not a status: it fades with age and disappears by itself after
 * the window. Nothing to click or maintain; a tap or hover only explains it. A task done
 * by people alone shows nothing (null). Reuses the round app marks of "via Claude".
 */
export const AgentPresenceChip = ({ taskId, fallback, size = 16 }: AgentPresenceChipProps) => {
    const { t } = useTranslation();
    const p = t.tasks.activity.via.presence;
    const apps = t.tasks.activity.via.apps;
    const raw = useTaskAgentPresence(Number(taskId), useOptionalAccessToken(), fallback);
    const { agents, nowMs } = useAgentPresence(raw);
    const [open, setOpen] = useState(false);
    const mark = useRef<HTMLElement>(null);
    // A finger has no hover to leave, and Safari sends no mouse events for a tap on plain text:
    // a press anywhere else closes the explanation (MIP-4257).
    useEffect(() => {
        if (!open) return;
        const close = (e: PointerEvent) => {
            if (!mark.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("pointerdown", close, true);
        return () => document.removeEventListener("pointerdown", close, true);
    }, [open]);
    if (agents.length === 0) return null;

    const appName = (a: AgentPresence) => (a.app === "other" ? p.otherApp : apps[a.app]);
    const ago = (a: AgentPresence) => {
        const m = minutesAgo(a, nowMs);
        return m < 1 ? p.justNow : fmt(p.minutesAgo, { count: m });
    };
    const whose = (a: AgentPresence) =>
        a.isYou ? p.yours : a.userName ? fmt(p.theirs, { name: a.userName }) : p.teammate;

    const shown = agents.slice(0, MAX_SHOWN);
    const extra = agents.length - shown.length;

    const tip = (
        <Box sx={{ display: "grid", gap: 0.5, maxWidth: 260 }}>
            {agents.map((a, i) => (
                <Typography key={i} level="body-xs" sx={{ color: "inherit" }}>
                    <b>{appName(a)}</b> · {whose(a)} · {ago(a)}
                </Typography>
            ))}
            <Typography level="body-xs" sx={{ color: "inherit", opacity: 0.8 }}>
                {p.hint}
            </Typography>
        </Box>
    );

    const toggle = (e: { stopPropagation: () => void }) => {
        // A tap explains the mark; it must not also open the row it sits in.
        e.stopPropagation();
        setOpen((o) => !o);
    };

    return (
        // Joy's own touch timer shuts a tooltip 1.5 s after the finger lifts, so a tapped
        // explanation was gone before it was read (MIP-4257).
        <AppTooltip open={open} size="sm" title={tip} disableTouchListener onOpenChange={setOpen}>
            <Box
                ref={mark}
                aria-expanded={open}
                aria-label={fmt(p.aria, { app: appName(agents[0]), ago: ago(agents[0]) })}
                component="span"
                data-agent-presence={agents.length}
                role="button"
                tabIndex={0}
                translate="no"
                sx={{
                    position: "relative",
                    display: "inline-flex",
                    flex: "none",
                    alignItems: "center",
                    gap: "2px",
                    p: "2px",
                    borderRadius: "999px",
                    backgroundColor: g.info.subtle,
                    // Steps with the freshest session's age (1 to 0.5); moves on the minute tick.
                    opacity: presenceOpacity(agents[0], nowMs),
                    transition: "opacity 0.6s ease",
                    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                    cursor: "default",
                    touchAction: "manipulation",
                    // A 36px touch target around a 16-20px mark; it does not move the layout.
                    "&::after": { content: '""', position: "absolute", inset: "-8px" },
                    "&:focus-visible": { outline: `2px solid ${g.info.text}`, outlineOffset: 1 },
                }}
                onClick={toggle}
                onKeyDown={(e: React.KeyboardEvent) => {
                    if (e.key === "Escape") setOpen(false);
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggle(e);
                    }
                }}
            >
                {shown.map((a, i) =>
                    a.app === "other" ? (
                        <HubRoundedIcon
                            key={i}
                            aria-hidden="true"
                            sx={{ fontSize: size, color: g.info.text }}
                        />
                    ) : (
                        <ViaAppIcon key={i} app={a.app} label={appName(a)} size={size} />
                    )
                )}
                {extra > 0 && (
                    <Typography
                        level="body-xs"
                        sx={{ color: g.info.text, paddingInlineEnd: 0.5, fontSize: rem(10) }}
                    >
                        +{extra}
                    </Typography>
                )}
            </Box>
        </AppTooltip>
    );
};
