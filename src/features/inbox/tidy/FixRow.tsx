// One line of a tidy report with its one fix (MIP-4100): "Set Open", "Put under ...". Nothing
// changes without the press; a task of another person names them first; the line then says what
// was done, with Undo.

import { memo, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Box, Button } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { withTasks } from "../../../i18n/sections/tasks";
import { g } from "../../../theme/tokens";
import { taskMetaLabel } from "../../tasks/utils/taskMeta";
import type { ReportItemV2, ReportStatus } from "../utils/genosReportV2";
import { FixBar } from "./FixBar";
import { barButtonSx, fixProblem } from "./fixWords";
import { fixKey, getFix, pressFix, subscribeFix, undoFix } from "./tidyFix";
import { useTidyReportOn } from "./tidyReportSwitch";

type Props = {
    item: ReportItemV2;
    userId: string;
    /** Draws the row, as it reads now: a status just set is on it. */
    children: (item: ReportItemV2) => ReactNode;
};

export const FixRow = memo(({ item, userId, children }: Props) => {
    const { t } = useTranslation(withTasks, withInbox);
    const c = t.inbox.report;
    const { accessToken } = useAuth();
    const on = useTidyReportOn();
    const fix = item.fix!;
    const taskId = item.taskId!;
    const key = fixKey(userId, taskId, fix.seen);
    const read = () => getFix(key);
    const entry = useSyncExternalStore(subscribeFix, read, read);
    const phase = entry?.phase;
    const [asking, setAsking] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    // The pressed button is replaced by another: focus goes with it.
    const focusNext = useRef(false);
    useEffect(() => {
        if (!focusNext.current || phase === "saving" || phase === "undoing") return;
        focusNext.current = false;
        button.current?.focus();
    }, [phase, asking]);

    const name = [item.displayId, item.title].filter(Boolean).join(" ");
    const statusName = (status: string) => taskMetaLabel(status, t.tasks.filters) || status;
    const place = fix.parent
        ? [fix.parent.displayId, fix.parent.title].filter(Boolean).join(" ")
        : "";
    const action = fix.parent
        ? fmt(c.tidyFixPut, { place })
        : fmt(fix.code === "quiet" ? c.tidyFixBack : c.tidyFixSet, {
              status: statusName(fix.to!),
          });
    const done = phase === "done" || phase === "undoing" || phase === "undo-failed";
    const doneWords =
        entry?.done?.kind === "status"
            ? fmt(c.tidyFixDoneStatus, { status: statusName(entry.done.to) })
            : entry?.done?.kind === "parent"
              ? fmt(c.tidyFixDonePut, { place: entry.done.place })
              : "";
    const shown: ReportItemV2 =
        done && entry?.done?.kind === "status"
            ? { ...item, status: entry.done.to as ReportStatus, customStatusId: null }
            : item;

    const touched = { taskIds: [taskId], projectId: item.project?.id ?? 0 };
    const press = () => {
        focusNext.current = true;
        if (fix.owner && !asking) {
            setAsking(true);
            return;
        }
        setAsking(false);
        const seen = entry?.seen?.[taskId] ?? fix.seen;
        void pressFix(
            accessToken,
            key,
            `/task/${taskId}/tidy-fix/`,
            fix.parent
                ? { code: fix.code, seen, parent_id: fix.parent.taskId }
                : { code: fix.code, seen, to: fix.to },
            () => (fix.parent ? { kind: "parent", place } : { kind: "status", to: fix.to! }),
            touched
        );
    };

    const problem = fixProblem(phase, c);
    const ask = asking
        ? fix.parent
            ? fmt(c.tidyFixAskPut, { name: fix.owner, place })
            : fmt(c.tidyFixAskStatus, { name: fix.owner, status: statusName(fix.to!) })
        : "";
    const said = problem || ask || (done ? doneWords : phase === "undone" ? c.tidyFixUndone : "");
    // Nothing left to press after a refusal that will repeat.
    const offers = on && !done && phase !== "gone" && phase !== "changed";
    const final = ["undo-changed", "archived", "members", "view-only"].includes(phase ?? "");

    return (
        <Box
            data-tidy-fix={done ? "done" : ""}
            // The Inbox row around the card opens the item on a click: a fix is not that.
            onClick={(event) => event.stopPropagation()}
        >
            <Box
                sx={{
                    opacity: done ? 0.6 : 1,
                    transition: `opacity ${g.motion.fast} ${g.ease}`,
                }}
            >
                {children(shown)}
            </Box>
            {on && (
                <FixBar failed={problem !== ""} live={said !== ""} said={said}>
                    {offers && !final && (
                        <AppTooltip
                            placement="top"
                            suppressed={!fix.parent || asking}
                            title={fix.parent ? action : ""}
                        >
                            <Button
                                ref={button}
                                aria-label={`${action}: ${name}`}
                                disabled={phase === "saving"}
                                loading={phase === "saving"}
                                size="sm"
                                sx={barButtonSx}
                                variant={asking ? "solid" : "soft"}
                                onClick={press}
                            >
                                <Box
                                    component="span"
                                    sx={{
                                        maxWidth: 260,
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {action}
                                </Box>
                            </Button>
                        </AppTooltip>
                    )}
                    {asking && (
                        <Button
                            color="neutral"
                            size="sm"
                            sx={barButtonSx}
                            variant="plain"
                            onClick={() => {
                                focusNext.current = true;
                                setAsking(false);
                            }}
                        >
                            {c.tidyFixCancel}
                        </Button>
                    )}
                    {done && (
                        <Button
                            ref={button}
                            aria-label={fmt(c.tidyFixUndoNamed, { task: name })}
                            color="neutral"
                            disabled={phase === "undoing"}
                            size="sm"
                            sx={barButtonSx}
                            variant="plain"
                            onClick={() => {
                                focusNext.current = true;
                                void undoFix(accessToken, key, touched);
                            }}
                        >
                            {c.answerUndo}
                        </Button>
                    )}
                </FixBar>
            )}
        </Box>
    );
});
FixRow.displayName = "FixRow";
