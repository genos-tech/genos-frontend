import { useState } from "react";
import HubRoundedIcon from "@mui/icons-material/HubRounded";
import { Box, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { ViaAppIcon } from "../../../components/ui/misc/ViaAppIcon";
import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import { useAgentPresence } from "../hooks/useAgentPresence";
import { minutesAgo, presenceOpacity, type AgentPresence } from "../utils/agentPresence";

type AgentPresenceChipProps = {
    /** The task's (or row's) `agentsRecentlyOnIt`, exactly as the API sent it. */
    agents: unknown;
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
export const AgentPresenceChip = ({ agents: raw, size = 16 }: AgentPresenceChipProps) => {
    const { t } = useTranslation();
    const p = t.tasks.activity.via.presence;
    const apps = t.tasks.activity.via.apps;
    const { agents, nowMs } = useAgentPresence(raw);
    const [open, setOpen] = useState(false);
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

    return (
        <AppTooltip open={open} size="sm" title={tip} onOpenChange={setOpen}>
            <Box
                aria-label={fmt(p.aria, { app: appName(agents[0]), ago: ago(agents[0]) })}
                component="span"
                data-agent-presence={agents.length}
                role="img"
                tabIndex={0}
                sx={{
                    display: "inline-flex",
                    flex: "none",
                    alignItems: "center",
                    gap: "2px",
                    p: "2px",
                    borderRadius: "999px",
                    backgroundColor: g.info.subtle,
                    // Fades with the freshest session's age; changes only on the minute tick.
                    opacity: presenceOpacity(agents[0], nowMs),
                    transition: "opacity 0.6s ease",
                    cursor: "default",
                    "&:focus-visible": { outline: `2px solid ${g.info.text}`, outlineOffset: 1 },
                }}
                onClick={() => setOpen((o) => !o)}
                onKeyDown={(e) => {
                    if (e.key === "Escape") setOpen(false);
                }}
            >
                {shown.map((a, i) =>
                    a.app === "other" ? (
                        <HubRoundedIcon key={i} sx={{ fontSize: size, color: g.info.text }} />
                    ) : (
                        <ViaAppIcon key={i} app={a.app} label={appName(a)} size={size} />
                    )
                )}
                {extra > 0 && (
                    <Typography level="body-xs" sx={{ color: g.info.text, pr: 0.5, fontSize: 10 }}>
                        +{extra}
                    </Typography>
                )}
            </Box>
        </AppTooltip>
    );
};
