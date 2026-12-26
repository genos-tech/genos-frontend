// "Ask about this note" modal.
//
// Layout:
//   - Header (close button)
//   - Summary section (markdown), with refresh button + "stale" banner
//     when the background fingerprint poll detected an edit
//   - Conversation section (delegated to AgentQAConversation)
//   - Input row (delegated to AgentQAInput)
//   - Footer: Clear-conversation
//
// Mirrors `ThreadAskModal` minus the save-as-note footer button — the
// thread version saves to a chat note for permanent record; for the
// note Q&A, the user is already viewing a note and per-turn Copy
// covers the rare "I want to keep this answer" case.

import { useMemo } from "react";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { Alert, Box, Button, Divider, Stack, Typography } from "@mui/joy";
import { useTheme } from "@mui/joy/styles";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { useNoteModalHostZIndex } from "../../components/modals/noteModalHostZIndex";
import { ErrorState } from "../../components/ui/feedback/ErrorState";
import { Spinner } from "../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";
import {
    agentMarkdownComponents,
    AgentQAConversation,
    AgentQAInput,
    agentQAUrlTransform,
    buildAgentTurnLabels,
    markdownAnswerSx,
    type AgentQALabels,
} from "../agentQA";
import { readableAiError } from "../agentQA/readableAiError";
import { useFollowAnswer } from "../agentQA/useFollowAnswer";
import { SpotlightResult } from "../spotlight/types";
import { UseNoteAskReturn } from "./useNoteAsk";

interface NoteAskModalProps {
    state: UseNoteAskReturn;
    // Click handler invoked when a citation hyperlink inside an answer
    // is activated. Receives the resolved SpotlightResult for the
    // entity. The caller is expected to navigate / open a preview /
    // close the modal as it sees fit — this component stays routing-
    // agnostic so it can sit anywhere in the tree.
    onSelectSource?: (source: SpotlightResult) => void;
}

// Build the labels of the conversation panel and the input from the
// note-specific i18n namespace. (What a turn itself says is
// `buildAgentTurnLabels`: one contract for every host.)
const buildLabels = (t: ReturnType<typeof useTranslation>["t"]): AgentQALabels => ({
    conversation: {
        empty: t.noteAsk.conversation.empty,
        placeholder: t.noteAsk.conversation.placeholder,
        send: t.noteAsk.conversation.send,
        cancel: t.noteAsk.conversation.cancel,
    },
    mentions: {
        ariaLabel: t.noteAsk.mentions.ariaLabel,
    },
});

// Human-readable "updated N ago" for the summary header.
const formatRelative = (iso: string, t: ReturnType<typeof useTranslation>["t"]): string => {
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) return "";
    const now = Date.now();
    const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
    if (diffSec < 60) return t.noteAsk.summary.updatedJustNow;
    const min = Math.floor(diffSec / 60);
    if (min < 60) return formatPlural(t.noteAsk.summary.updatedMinutes, min);
    const hr = Math.floor(min / 60);
    if (hr < 24) return formatPlural(t.noteAsk.summary.updatedHours, hr);
    const days = Math.floor(hr / 24);
    return formatPlural(t.noteAsk.summary.updatedDays, days);
};

// Tiny ICU-plural picker — see the matching helper in ThreadAskModal.
const formatPlural = (template: string, count: number): string => {
    const match = /one\s*\{([^}]*)\}\s*other\s*\{([^}]*)\}/.exec(template);
    if (!match) return template;
    const chosen = count === 1 ? match[1] : match[2];
    return chosen.replace(/#/g, String(count));
};

export const NoteAskModal = ({ state, onSelectSource }: NoteAskModalProps) => {
    const theme = useTheme();
    const { t } = useTranslation();
    const hostZIndex = useNoteModalHostZIndex();

    const labels = useMemo(() => buildLabels(t), [t]);
    const turnLabels = useMemo(() => buildAgentTurnLabels(t, "noteAsk"), [t]);

    const updatedLabel = useMemo(
        () => (state.summary ? formatRelative(state.summary.lastUpdatedIso, t) : ""),
        [state.summary, t]
    );

    const ask = state.agentQA.ask;
    const turnsCount = state.agentQA.turns.length;
    const hasInFlightAnswer =
        ask.isStreaming ||
        ask.askError ||
        ask.answer ||
        ask.toolEvents.length > 0 ||
        ask.pendingApproval !== null;

    const followRef = useFollowAnswer(ask.isStreaming);

    const noteTitle = state.summary?.noteTitle || "";

    return (
        <ModalFrame
            closeLabel={t.noteAsk.modal.close}
            description={noteTitle ? noteTitle : undefined}
            hostZIndex={hostZIndex}
            icon={<AutoAwesomeRoundedIcon sx={{ color: g.accent.text }} />}
            open={state.isOpen}
            size="xl"
            title={t.noteAsk.modal.title}
            zIndex={theme.zIndex.modal}
            actions={
                <Button
                    color="neutral"
                    disabled={turnsCount === 0 && !hasInFlightAnswer}
                    variant="plain"
                    onClick={state.agentQA.clearConversation}
                >
                    {t.noteAsk.conversation.clear}
                </Button>
            }
            headerDivider
            ownsListboxPopups
            onClose={state.close}
        >
            {/* Summary */}
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 1, mt: 0.5 }}>
                <Typography level="title-sm">{t.noteAsk.summary.sectionTitle}</Typography>
                {state.summary && !state.summaryLoading ? (
                    <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                        {updatedLabel}
                    </Typography>
                ) : null}
                <Box sx={{ flex: 1 }} />
                <Button
                    disabled={state.summaryLoading || !state.summary}
                    size="sm"
                    startDecorator={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                    variant="plain"
                    onClick={state.refreshSummary}
                >
                    {t.noteAsk.summary.refresh}
                </Button>
            </Stack>

            {state.summaryLoading && !state.summary ? (
                <Box sx={{ py: 2 }}>
                    <Spinner caption={t.noteAsk.summary.loading} />
                </Box>
            ) : null}

            {state.summaryError ? (
                <ErrorState
                    data-error="noteAsk-summary"
                    size="xs"
                    title={readableAiError(state.summaryError, t.noteAsk.errors.loadFailed)}
                    onRetry={state.refreshSummary}
                />
            ) : null}

            {state.summary ? (
                <Box
                    sx={{
                        ...markdownAnswerSx(),
                        px: 1.25,
                        py: 1,
                        borderRadius: "md",
                        bgcolor: g.hover,
                    }}
                >
                    <ReactMarkdown
                        components={agentMarkdownComponents}
                        remarkPlugins={[remarkGfm]}
                        urlTransform={agentQAUrlTransform}
                    >
                        {state.summary.text}
                    </ReactMarkdown>
                </Box>
            ) : null}

            {state.staleSummary ? (
                <Alert color="warning" sx={{ mt: 1 }}>
                    <Stack alignItems="center" direction="row" spacing={1}>
                        <Typography level="body-sm">{t.noteAsk.summary.stale.banner}</Typography>
                        <Button
                            color="warning"
                            disabled={state.summaryLoading}
                            size="sm"
                            variant="soft"
                            onClick={state.refreshSummary}
                        >
                            {t.noteAsk.summary.stale.refreshAction}
                        </Button>
                    </Stack>
                </Alert>
            ) : null}

            <Divider sx={{ my: 2 }} />

            {/* Followed to its end while an answer streams. */}
            <Box ref={followRef}>
                {/* Conversation */}
                <Typography level="title-sm" sx={{ mb: 1 }}>
                    {t.noteAsk.conversation.header}
                </Typography>
                <AgentQAConversation
                    labels={labels}
                    state={state.agentQA}
                    turnLabels={turnLabels}
                    onSelectSource={onSelectSource}
                />

                {/* Input — disabled until the summary loads so the
                        agent's system prompt has the summary to inject. */}
                <Box sx={{ mt: 1 }}>
                    <AgentQAInput
                        disabled={!state.summary}
                        labels={labels}
                        state={state.agentQA}
                    />
                </Box>
            </Box>
        </ModalFrame>
    );
};
