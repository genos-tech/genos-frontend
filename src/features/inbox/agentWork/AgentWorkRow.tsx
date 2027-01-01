import { memo, useId, useState, type ElementType } from "react";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { Box, Button, Typography } from "@mui/joy";
import { useNavigate } from "react-router-dom";

import { Bubble } from "../../../components/ui/bubble";
import { PlainButton } from "../../../components/ui/PlainButton";
import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { withTasks } from "../../../i18n/sections/tasks";
import { taskPath } from "../../../services/notifications/intentDestination";
import { focusRing, g, type } from "../../../theme/tokens";
import { statusText } from "../../tasks/components/dashboard/taskHomeHelpers";
import { InboxItemAvatar } from "../components/InboxItemAvatar";
import type { InboxTone } from "../components/inboxItemConfig";
import type { BoardRow, BoardUpdate } from "./agentBoard";
import { clockOrDate } from "./boardTimes";

type Props = {
    row: BoardRow;
    Icon: ElementType;
    tone: InboxTone;
    /** What the section knows about this task: "2 min ago", "Reported done 09:40". */
    signals: string[];
};

/**
 * One task on the "Agent work" tab, in the frame of every Inbox card. Closed: title, what the
 * section knows, project and app, and one line of the newest update. Open: the last three
 * updates and "Open task".
 */
const Row = ({ row, Icon, tone, signals }: Props) => {
    const { t, locale } = useTranslation(withInbox);
    const { t: tasks } = useTranslation(withTasks);
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const urlLinkModal = useUrlLinkModal();
    const navigate = useNavigate();
    const w = t.inbox.agentWork;

    const appName = (app: string | null): string | null => {
        if (!app) return null;
        if (app === "claude") return "Claude";
        if (app === "chatgpt") return "ChatGPT";
        return app === "api_key" ? w.apiKey : w.otherApp;
    };
    const updateText = (update: BoardUpdate): string =>
        update.kind === "status"
            ? fmt(w.status, {
                  status: statusText(
                      update.value,
                      tasks.tasks.dashboard.statusLabels,
                      update.value
                  ),
              })
            : update.value;

    const openTask = () => {
        if (row.projectId === null) return;
        const path = taskPath(row.projectId, row.taskId);
        if (urlLinkModal) urlLinkModal.openModalByHref(path, { fullPageHref: path });
        else navigate(path);
    };

    const meta = [...signals, row.projectName, appName(row.app)].filter(Boolean) as string[];
    const newest = row.updates[0];

    return (
        <Bubble
            align="gutter"
            avatar={<InboxItemAvatar actor={null} byGenos={false} Icon={Icon} tone={tone} />}
            layout="compact"
            narrowBody="beside"
            sx={{ py: 1, px: { xs: 1.5, md: 2 } }}
        >
            <PlainButton
                aria-controls={open ? panelId : undefined}
                aria-expanded={open}
                sx={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 1,
                    width: "100%",
                    minWidth: 0,
                    textAlign: "start",
                    borderRadius: g.radius.sm,
                    cursor: "pointer",
                    "&:hover": { bgcolor: g.hover },
                    "&:focus-visible": focusRing,
                }}
                onClick={() => setOpen((value) => !value)}
            >
                <Box component="span" sx={{ display: "block", flex: 1, minWidth: 0 }}>
                    {/* A cut text reads in its own direction, so the ellipsis is at its end.
                        `left` is mirrored in Arabic: both stay on the row's starting side. */}
                    <Box
                        component="span"
                        dir="auto"
                        sx={{
                            textAlign: "left",
                            ...type("body-md"),
                            color: g.text.primary,
                            display: "-webkit-box",
                            WebkitBoxOrient: "vertical",
                            WebkitLineClamp: open ? "unset" : 2,
                            overflow: "hidden",
                            overflowWrap: "anywhere",
                        }}
                    >
                        {row.title}
                    </Box>
                    <Box
                        component="span"
                        sx={{
                            ...type("body-xs"),
                            display: "flex",
                            flexWrap: "wrap",
                            columnGap: 1,
                            color: g.text.secondary,
                            overflowWrap: "anywhere",
                        }}
                    >
                        {meta.map((part, index) => (
                            <Box key={index} component="span">
                                {/* `bdi`: a name keeps its own direction, the row keeps the page's. */}
                                <bdi>{part}</bdi>
                                {index < meta.length - 1 && (
                                    <Box
                                        component="span"
                                        sx={{ marginInlineStart: 1 }}
                                        aria-hidden
                                    >
                                        ·
                                    </Box>
                                )}
                            </Box>
                        ))}
                    </Box>
                    {!open && newest && (
                        <Box
                            component="span"
                            dir="auto"
                            sx={{
                                textAlign: "left",
                                ...type("body-sm"),
                                display: "block",
                                mt: 0.25,
                                color: g.text.tertiary,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                        >
                            {updateText(newest)}
                        </Box>
                    )}
                </Box>
                <ExpandMoreRoundedIcon
                    sx={{
                        fontSize: 18,
                        flexShrink: 0,
                        color: g.text.tertiary,
                        transform: open ? "rotate(180deg)" : "none",
                    }}
                    aria-hidden
                />
            </PlainButton>

            {open && (
                <Box id={panelId} sx={{ mt: 1 }}>
                    {row.updates.length > 0 && (
                        <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mb: 1 }}>
                            {row.updates.map((update, index) => (
                                <Box key={index} component="li" sx={{ mb: 0.75 }}>
                                    <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                                        {[
                                            clockOrDate(update.at, locale),
                                            appName(update.app) ?? update.name,
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </Typography>
                                    <Typography
                                        level="body-sm"
                                        sx={{
                                            color: g.text.secondary,
                                            overflowWrap: "anywhere",
                                        }}
                                    >
                                        <bdi>{updateText(update)}</bdi>
                                    </Typography>
                                </Box>
                            ))}
                        </Box>
                    )}
                    {row.projectId !== null && (
                        <Button
                            color="neutral"
                            size="sm"
                            startDecorator={<OpenInNewRoundedIcon sx={{ fontSize: 16 }} />}
                            variant="outlined"
                            onClick={openTask}
                        >
                            {t.inbox.taskReminder.openTask}
                        </Button>
                    )}
                </Box>
            )}
        </Bubble>
    );
};

/** Every read of the board makes new objects: a row is drawn again only if what it says changed. */
export const AgentWorkRow = memo(
    Row,
    (a, b) =>
        a.Icon === b.Icon &&
        a.tone === b.tone &&
        JSON.stringify([a.row, a.signals]) === JSON.stringify([b.row, b.signals])
);
