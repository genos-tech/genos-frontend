// "Review" on two tasks that are likely the same work (MIP-4100): what "Mark as the same" would
// do, read fresh from the server, before anything is changed. Names whose tasks they are.

import { useEffect, useState } from "react";
import SwapVertRoundedIcon from "@mui/icons-material/SwapVertRounded";
import { Box, Button, Chip, Typography } from "@mui/joy";

import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { authApi } from "../../../services/api";
import { g, type } from "../../../theme/tokens";
import { barButtonSx } from "./fixWords";

export type SameSide = { taskId: number; seen: string };

type About = {
    task_id: number;
    display_id: string;
    title: string;
    status: string;
    owner: string;
    comments: number;
    sub_tasks: number;
};

type Preview = {
    mode: "mark" | "link_only";
    why: "" | "other_project" | "kept_finished" | "hidden_waiting" | "would_loop";
    keep: About;
    drop: About;
    sub_tasks: number;
    waiting: number;
    blockers: number;
    pull_requests: number;
    freed: number;
};

type Props = {
    open: boolean;
    onClose: () => void;
    /** The one that would be rejected, and the one kept, before any swap. */
    drop: SameSide;
    keep: SameSide;
    onMark: (drop: SameSide, keep: SameSide, dropName: string) => void;
};

type AboutProps = { about: About; label: string; tone: "success" | "warning" };

const TaskAbout = ({ about, label, tone }: AboutProps) => {
    const { t } = useTranslation(withInbox);
    const c = t.inbox.report;
    const facts = [
        fmt(c.tidyComments, { n: about.comments }),
        fmt(c.tidySubTasks, { n: about.sub_tasks }),
        about.owner,
    ].filter(Boolean);
    return (
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, py: 1 }}>
            <Chip color={tone} size="sm" sx={{ flexShrink: 0 }} variant="soft">
                {label}
            </Chip>
            <Box sx={{ minWidth: 0 }}>
                <Typography
                    dir="auto"
                    sx={{ ...type("body-sm"), color: g.text.primary, overflowWrap: "anywhere" }}
                >
                    <Box component="span" sx={{ fontWeight: 600 }}>
                        {about.display_id}
                    </Box>{" "}
                    {about.title}
                </Typography>
                <Typography sx={{ ...type("body-xs"), color: g.text.secondary }}>
                    {facts.join(" · ")}
                </Typography>
            </Box>
        </Box>
    );
};

export const SameReviewDialog = ({ open, onClose, drop, keep, onMark }: Props) => {
    const { t } = useTranslation(withInbox);
    const c = t.inbox.report;
    const { accessToken } = useAuth();
    const [swapped, setSwapped] = useState(false);
    const [read, setRead] = useState<{ key: string; preview?: Preview; problem?: string } | null>(
        null
    );
    const [from, to] = swapped ? [keep, drop] : [drop, keep];
    const key = `${from.taskId}|${to.taskId}`;

    useEffect(() => {
        if (!open) {
            setRead(null);
            setSwapped(false);
        }
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const api = authApi(accessToken);
        if (!api) {
            setRead({ key, problem: "failed" });
            return;
        }
        let live = true;
        api.get(`/task/${from.taskId}/same-as/${to.taskId}/`, {
            params: { seen: from.seen, other_seen: to.seen },
        }).then(
            (res) => live && setRead({ key, preview: res.data as Preview }),
            (error) => {
                const code = (error as { response?: { data?: { code?: string } } })?.response?.data
                    ?.code;
                if (live) setRead({ key, problem: code ?? "failed" });
            }
        );
        return () => {
            live = false;
        };
    }, [open, accessToken, key, from.taskId, from.seen, to.taskId, to.seen]);

    const current = read?.key === key ? read : null;
    const preview = current?.preview;
    const linkOnly = preview?.mode === "link_only";
    const problem = current?.problem
        ? current.problem === "changed"
            ? c.tidyFixChanged
            : current.problem === "archived"
              ? c.tidyFixArchived
              : current.problem === "view_only"
                ? c.tidyFixViewOnly
                : c.tidySameUnread
        : "";

    const lines: string[] = [];
    if (preview) {
        const kept = preview.keep.display_id;
        const dropped = preview.drop.display_id;
        if (preview.why === "other_project") lines.push(c.tidyLinkOtherProject);
        if (preview.why === "kept_finished") lines.push(fmt(c.tidyLinkFinished, { task: kept }));
        if (preview.why === "hidden_waiting") lines.push(c.tidyLinkHidden);
        if (preview.why === "would_loop") lines.push(c.tidyLinkLoop);
        if (preview.freed) lines.push(fmt(c.tidyFreed, { task: dropped, n: preview.freed }));
        if (preview.sub_tasks)
            lines.push(fmt(c.tidyMoveSubTasks, { task: kept, n: preview.sub_tasks }));
        if (preview.waiting)
            lines.push(fmt(c.tidyMoveWaiting, { task: kept, n: preview.waiting }));
        if (preview.blockers)
            lines.push(fmt(c.tidyMoveBlockers, { task: kept, n: preview.blockers }));
        if (preview.pull_requests)
            lines.push(fmt(c.tidyMovePrs, { task: kept, n: preview.pull_requests }));
        lines.push(c.tidyCommentBoth);
        for (const [about, id] of [
            [preview.drop, dropped],
            [preview.keep, kept],
        ] as const)
            if (about.owner) lines.push(fmt(c.tidyTheirs, { task: id, name: about.owner }));
    }

    return (
        <ModalFrame
            open={open}
            size="sm"
            title={c.tidySameTitle}
            actions={
                preview ? (
                    <Box
                        sx={{
                            display: "flex",
                            flexWrap: "wrap",
                            justifyContent: "flex-end",
                            gap: 1,
                            width: "100%",
                        }}
                    >
                        {preview.keep.status !== "Closed" && (
                            <Button
                                color="neutral"
                                size="sm"
                                startDecorator={<SwapVertRoundedIcon sx={{ fontSize: 16 }} />}
                                sx={{ ...barButtonSx, marginInlineEnd: "auto" }}
                                variant="plain"
                                onClick={() => setSwapped((v) => !v)}
                            >
                                {c.tidySwap}
                            </Button>
                        )}
                        <Button
                            size="sm"
                            sx={barButtonSx}
                            onClick={() => onMark(from, to, preview.drop.display_id)}
                        >
                            {linkOnly ? c.tidyLinkTwo : c.tidyMarkSame}
                        </Button>
                    </Box>
                ) : undefined
            }
            onClose={onClose}
        >
            {preview ? (
                <Box data-tidy-review={preview.mode}>
                    <TaskAbout
                        about={preview.keep}
                        label={linkOnly ? c.tidyLinkChip : c.tidyKeep}
                        tone="success"
                    />
                    <TaskAbout
                        about={preview.drop}
                        label={linkOnly ? c.tidyLinkChip : c.tidyReject}
                        tone={linkOnly ? "success" : "warning"}
                    />
                    <Box component="ul" sx={{ m: 0, mt: 0.5, paddingInlineStart: "18px" }}>
                        {lines.map((line) => (
                            <Typography
                                key={line}
                                component="li"
                                sx={{ ...type("body-sm"), color: g.text.secondary }}
                            >
                                {line}
                            </Typography>
                        ))}
                    </Box>
                </Box>
            ) : problem ? (
                <Typography role="alert" sx={{ ...type("body-sm"), color: g.danger.text }}>
                    {problem}
                </Typography>
            ) : (
                <Spinner caption={c.tidySameReading} />
            )}
        </ModalFrame>
    );
};
