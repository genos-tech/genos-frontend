import { useState } from "react";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { Box, Button, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { g } from "../../../../../../theme/tokens";
import type { AiAsk, AiAskAction } from "../../../../services/taskAiAsks";
import { parseServerTime } from "../../../../utils/relativeAge";
import { VIA_APP_NAMES } from "../../../../utils/viaSource";

type Shown = Omit<AiAsk, "commentId">;

type Props<A extends Shown> = {
    ask: A;
    /** The last button press did not save. */
    failed: boolean;
    onAct: (ask: A, action: AiAskAction) => Promise<void>;
    /** What "closed" is called where it is not the task that closed. */
    closedWords?: string;
    /** Shows the reply that finished it. Left out where that comment is not in the list. */
    onSeeReply?: (commentId: number) => void;
};

/**
 * What an "@AI app" comment adds under its own text (MIP-4336): where the ask stands, and the
 * asker's own buttons. Everyone else gets one quiet line.
 */
export const TaskAiAskStrip = <A extends Shown>({
    ask,
    failed,
    onAct,
    closedWords,
    onSeeReply,
}: Props<A>) => {
    const { t, locale } = useTranslation(withTasks);
    const words = t.tasks.aiAsk;
    const [busy, setBusy] = useState<AiAskAction | null>(null);

    const at = parseServerTime((ask.state === "done" ? ask.doneAt : ask.seenAt) ?? "");
    const time =
        at === null
            ? ""
            : new Date(at).toLocaleString(
                  locale,
                  new Date(at).toDateString() === new Date().toDateString()
                      ? { hour: "numeric", minute: "2-digit" }
                      : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
              );
    const appName = (app: Shown["seenApp"]) =>
        (VIA_APP_NAMES as Record<string, string | undefined>)[app ?? ""] ?? words.anApp;

    const line = {
        waiting: words.waiting,
        seen: fmt(words.seenBy, { app: appName(ask.seenApp), time }),
        done: ask.doneApp
            ? fmt(words.doneBy, { app: appName(ask.doneApp), time })
            : fmt(words.done, { time }),
        closed: closedWords ?? words.closed,
    }[ask.state];
    const stateWord = {
        waiting: words.stateWaiting,
        seen: words.stateSeen,
        done: words.stateDone,
        closed: words.stateClosed,
    }[ask.state];

    const Icon = {
        waiting: ScheduleRoundedIcon,
        seen: VisibilityRoundedIcon,
        done: CheckRoundedIcon,
        closed: CheckRoundedIcon,
    }[ask.state];

    const press = async (action: AiAskAction) => {
        setBusy(action);
        try {
            await onAct(ask, action);
        } finally {
            setBusy(null);
        }
    };
    const button = (label: string, action: AiAskAction | null, onClick: () => void) => (
        <Button
            color="neutral"
            disabled={busy !== null && busy !== action}
            loading={action !== null && busy === action}
            size="sm"
            sx={{ minHeight: 28, px: 1, "@media (pointer: coarse)": { minHeight: 44 } }}
            variant="plain"
            onClick={onClick}
        >
            {label}
        </Button>
    );

    return (
        <Box
            data-state={ask.state}
            data-testid="task-ai-ask"
            sx={{
                mt: 1,
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                columnGap: 1,
                rowGap: 0.25,
                color: g.text.secondary,
            }}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
        >
            <Typography
                aria-live="polite"
                level="body-sm"
                sx={{ color: "inherit", overflowWrap: "anywhere" }}
                startDecorator={
                    ask.mine ? (
                        <Icon
                            sx={{
                                fontSize: 16,
                                color: ask.state === "done" ? g.success.text : undefined,
                            }}
                            aria-hidden
                        />
                    ) : (
                        <AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} aria-hidden />
                    )
                }
            >
                {ask.mine ? line : fmt(words.teammate, { name: ask.askerName, state: stateWord })}
            </Typography>
            {/* One group, so that on a narrow screen the buttons move down together. */}
            {ask.mine && ask.state !== "closed" && (
                <Box sx={{ display: "flex", columnGap: 0.5 }}>
                    {ask.state === "waiting" &&
                        button(words.cancel, "cancel", () => press("cancel"))}
                    {ask.state === "seen" && (
                        <>
                            {button(words.markDone, "done", () => press("done"))}
                            {button(words.cancel, "cancel", () => press("cancel"))}
                        </>
                    )}
                    {ask.state === "done" && (
                        <>
                            {ask.doneCommentId !== null &&
                                onSeeReply &&
                                button(words.seeReply, null, () =>
                                    onSeeReply(ask.doneCommentId as number)
                                )}
                            {button(words.askAgain, "again", () => press("again"))}
                        </>
                    )}
                </Box>
            )}
            {failed && (
                <Typography level="body-xs" role="alert" sx={{ color: g.danger.text }}>
                    {words.failed}
                </Typography>
            )}
        </Box>
    );
};
