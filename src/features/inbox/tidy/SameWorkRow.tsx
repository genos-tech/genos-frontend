// Two tasks a tidy report calls likely the same work (MIP-4097): the two rows, one frame around
// them, and under them what is meant and "Not the same". The rows are the card's own and are handed
// in, so each opens its task and its status can be changed where it stands.

import { memo, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import { Box, Button, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { focusRing, g, type } from "../../../theme/tokens";
import { getNotSame, pairKey, sayNotSame, subscribeNotSame, undoNotSame } from "./notSame";
import { useTidyReportOn } from "./tidyReportSwitch";

type Props = {
    taskId: number;
    otherId: number;
    /** Whose answer it is: two members can sign in one after the other in one tab. */
    userId: string;
    /** "DEMO-61 Title": name the two in every label, so a screen reader hears which pair. */
    name: string;
    otherName: string;
    children: ReactNode;
};

export const SameWorkRow = memo(
    ({ taskId, otherId, userId, name, otherName, children }: Props) => {
        const { t } = useTranslation(withInbox);
        const c = t.inbox.report;
        const { accessToken } = useAuth();
        const on = useTidyReportOn();
        const key = pairKey(userId, taskId, otherId);
        const read = () => getNotSame(key);
        const phase = useSyncExternalStore(subscribeNotSame, read, read);
        const buttonRef = useRef<HTMLButtonElement>(null);
        // The pressed button is replaced by the other one: focus goes with it.
        const focusNext = useRef(false);
        const answered = phase === "saving" || phase === "saved" || phase === "undo-failed";
        useEffect(() => {
            if (!focusNext.current || phase === "saving" || phase === "undoing") return;
            focusNext.current = false;
            buttonRef.current?.focus();
        }, [phase]);

        const pair = { task: name, other: otherName };
        const failed = phase === "failed" || phase === "undo-failed" || phase === "gone";
        const said =
            phase === "gone"
                ? c.answerGone
                : phase === "failed"
                  ? c.answerFailed
                  : phase === "undo-failed"
                    ? c.answerUndoFailed
                    : answered
                      ? c.tidyNotSameDone
                      : c.tidySameWork;
        const press = () => {
            focusNext.current = true;
            void (answered
                ? undoNotSame(accessToken, userId, taskId, otherId)
                : sayNotSame(accessToken, userId, taskId, otherId));
        };

        return (
            <Box
                aria-label={fmt(c.tidyPair, pair)}
                data-tidy-pair={answered ? "answered" : ""}
                role="group"
                sx={{
                    border: "1px solid",
                    borderColor: g.border.subtle,
                    borderRadius: g.radius.md,
                    m: 0.5,
                    minWidth: 0,
                }}
                // The Inbox row around the card opens the item on a click: an answer is not that.
                onClick={(event) => event.stopPropagation()}
            >
                <Box
                    sx={{
                        opacity: answered ? 0.55 : 1,
                        transition: `opacity ${g.motion.fast} ${g.ease}`,
                    }}
                >
                    {children}
                </Box>
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        columnGap: 1,
                        px: 1,
                        pb: 0.5,
                        minHeight: { xs: 40, sm: 32 },
                    }}
                >
                    <Typography
                        role={failed ? "alert" : phase ? "status" : undefined}
                        sx={{
                            ...type("body-xs"),
                            color: failed ? g.danger.text : g.text.secondary,
                            minWidth: 0,
                            overflowWrap: "anywhere",
                        }}
                    >
                        {said}
                    </Typography>
                    {on && phase !== "gone" && (
                        <AppTooltip placement="top" suppressed={answered} title={c.tidyNotSameTip}>
                            <Button
                                ref={buttonRef}
                                aria-label={fmt(
                                    answered ? c.tidyUndoNamed : c.tidyNotSameNamed,
                                    pair
                                )}
                                color="neutral"
                                disabled={phase === "saving" || phase === "undoing"}
                                size="sm"
                                variant="plain"
                                startDecorator={
                                    answered ? undefined : (
                                        <LinkOffRoundedIcon sx={{ fontSize: 16 }} />
                                    )
                                }
                                sx={{
                                    minHeight: { xs: 40, sm: 32 },
                                    px: 1,
                                    flexShrink: 0,
                                    "&:focus-visible": focusRing,
                                }}
                                onClick={press}
                            >
                                {answered ? c.answerUndo : c.tidyNotSame}
                            </Button>
                        </AppTooltip>
                    )}
                </Box>
            </Box>
        );
    }
);
SameWorkRow.displayName = "SameWorkRow";
