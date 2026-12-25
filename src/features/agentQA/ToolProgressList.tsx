// Agent activity strip — renders each tool the agent has fired so the
// user sees progress in real time. Used by every agent surface
// (Spotlight, per-thread Ask, future per-note Ask) so the surfaces
// report progress identically.
//
// Rules:
//   - Pending step → spinner + a friendly label for the tool
//   - Done step    → green ✓ + the backend-produced `summary`
//   - Errored step → red ✗ + the friendly label and why, in the person's
//     language: the reason when the server names it with a code, else one line
//     saying the action couldn't be completed. `error` itself is written for
//     the model and is not shown (MIP-3758)
//
// The pending / error label comes from `getToolLabel` (the localized
// tool_name → phrase map) so a non-technical user never sees a raw
// engineering identifier like `search_knowledge_base` or an arg dump
// like `create_task(title="…", project_id=3)`.

import { Box, Chip, Typography } from "@mui/joy";

import { Spinner } from "../../components/ui/feedback/Skeleton";
import { fmt, useTranslation, type Messages } from "../../i18n";
import { g } from "../../theme/tokens";
import { refusalReason } from "./approval/chatCardFacts";
import { clipText, parsePath, showValue, specFor } from "./approval/editableFields";
import { getToolLabel } from "./toolLabels";
import { formatDurationMs } from "./toolProgressHelpers";
import type { ToolEvent } from "./types";

interface ToolProgressListProps {
    events: ToolEvent[];
}

export const ToolProgressList = ({ events }: ToolProgressListProps) => {
    if (events.length === 0) return null;
    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                gap: 0.25,
                mb: 0.75,
                pl: 0.25,
                borderLeft: "2px solid",
                borderColor: g.border.subtle,
            }}
        >
            {events.map((e) => (
                <ToolProgressRow key={`${e.step}:${e.tool_name}`} event={e} />
            ))}
        </Box>
    );
};

// What the person changed before approving, as it ran: `Title: ...`, and for a
// bulk row `PRJ-12 · Priority: High`. A long body is clipped to a few words; the
// values are the ones typed, so no `current -> new` is shown (the snapshot a
// card carries describes the proposal, not the edit).
const EditedValues = ({ event }: { event: ToolEvent }) => {
    const { t } = useTranslation();
    const edited = event.edited_arguments;
    if (!event.edited || !edited) return null;
    const words = {
        cleared: t.agentApproval.cleared,
        noTags: t.agentApproval.edit.noTags,
        meta: t.tasks.filters,
    };
    const timeZone =
        typeof event.arguments?.time_zone === "string" ? event.arguments.time_zone : undefined;
    const rows = Array.isArray(event.arguments?.updates)
        ? (event.arguments.updates as Array<{ display_id?: string } | null>)
        : [];

    const lines = Object.entries(edited).map(([path, value]) => {
        const spec = specFor(event.tool_name, path);
        if (!spec) return { path, text: `${path}: ${clipText(JSON.stringify(value))}` };
        const label = t.agentApproval.edit.fields[spec.label];
        const row = parsePath(path)?.row;
        const where =
            row === undefined
                ? ""
                : `${rows[row]?.display_id || fmt(t.agentApproval.edit.row, { n: row + 1 })} · `;
        const shown = showValue(spec, value, words, timeZone);
        return {
            path,
            text: `${where}${label}: ${spec.kind === "body" ? clipText(shown) : shown}`,
        };
    });
    return (
        <Box
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "baseline",
                columnGap: 0.75,
                rowGap: 0.1,
                pl: "34px",
                pb: 0.25,
            }}
        >
            <Chip
                color="warning"
                size="sm"
                sx={{ fontSize: "0.6875rem", "--Chip-minHeight": "16px" }}
                variant="soft"
            >
                {t.agentApproval.edit.edited}
            </Chip>
            {lines.map(({ path, text }) => (
                <Typography
                    key={path}
                    level="body-xs"
                    sx={{ color: g.text.secondary, overflowWrap: "anywhere", minWidth: 0 }}
                >
                    {text}
                </Typography>
            ))}
        </Box>
    );
};

// A step that ended without its change and no card was refused: the person rejected it, or it
// could not be prepared. A chat write says why, in the card's reasons.
const noCardWords = (t: Messages, code: string | undefined): string | undefined => {
    if (code === "rejected") return t.agentApproval.stepRejected;
    if (code === "not_possible") return t.agentApproval.notPrepared;
    return refusalReason(t.agentApproval.chatWrite.outOfDateReasons, code);
};

// A refused approval of a chat write, named by a code, in the card's words: what will not be
// done, then why.
const refusedWords = (t: Messages, event: ToolEvent): string | undefined => {
    const words = t.agentApproval.chatWrite;
    const reason = refusalReason(words.outOfDateReasons, event.error_code);
    if (!reason) return undefined;
    const header = words.outOfDate[event.tool_name.split("_")[0] as keyof typeof words.outOfDate];
    if (!header) return reason;
    return `${header}${header.endsWith("。") ? "" : " "}${reason}`;
};

const ToolProgressRow = ({ event }: { event: ToolEvent }) => {
    const { t } = useTranslation();
    const isPending = event.status === "pending";
    const isError = event.status === "error";

    const label = event.summary || getToolLabel(event.tool_name, t);
    const why = isError
        ? (noCardWords(t, event.refusal_code) ??
          refusedWords(t, event) ??
          t.agentApproval.stepFailed)
        : undefined;

    return (
        <>
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.75,
                    pl: 1,
                    py: 0.25,
                    fontSize: "0.9375rem",
                }}
            >
                {isPending && <Spinner size="xs" />}
                {!isPending && !isError && (
                    <Box
                        component="span"
                        sx={{
                            color: "success.500",
                            fontWeight: 700,
                            width: 14,
                            textAlign: "center",
                        }}
                    >
                        ✓
                    </Box>
                )}
                {isError && (
                    <Box
                        component="span"
                        sx={{
                            color: "danger.500",
                            fontWeight: 700,
                            width: 14,
                            textAlign: "center",
                        }}
                    >
                        ✗
                    </Box>
                )}
                <Typography
                    level="body-sm"
                    sx={{
                        color: isError
                            ? g.danger.text
                            : isPending
                              ? g.text.secondary
                              : g.text.primary,
                    }}
                >
                    {isError ? `${getToolLabel(event.tool_name, t)}: ${why}` : label}
                </Typography>
                {/* Server-measured execution time (absent while pending, on
                cache hits, and against older backends). Dim + tabular so
                a column of steps reads like a profile. */}
                {typeof event.duration_ms === "number" && (
                    <Typography
                        level="body-xs"
                        sx={{
                            flexShrink: 0,
                            whiteSpace: "nowrap",
                            fontVariantNumeric: "tabular-nums",
                            color: g.text.secondary,
                        }}
                    >
                        {formatDurationMs(event.duration_ms)}
                    </Typography>
                )}
            </Box>
            {!isPending && !isError && <EditedValues event={event} />}
        </>
    );
};
