import { useEffect, useRef, useState } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import { Box, Button, IconButton, Input, Stack, Typography } from "@mui/joy";

import { invisibleHitAreaSx } from "../../../components/ui/touchTargets";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g } from "../../../theme/tokens";
import { isolateText } from "../../../utils/bidi";
import { FilterLineView } from "../../safety/filterLine/FilterLine";
import {
    recommendedOption,
    type AgentQuestion,
    type QuestionOutcome,
} from "../services/agentQuestions";

type Props = {
    question: Pick<AgentQuestion, "options" | "recommendation" | "recommendedOption">;
    outcome?: QuestionOutcome;
    /** A tapped option (a string) or the text typed for a question that has no options. */
    onAnswer: (answer: string | { text: string }) => void;
    /** A surface's own words for "saved here", with `{answer}` (the "Agent work" tab). */
    savedText?: string;
};

/**
 * The part of an agent question a person answers with (MIP-3286, MIP-3310): the options as buttons
 * (the recommended one solid with a star), or a text box when there are none, and what a tap did
 * (saving, the answer in place, "already answered", a calm failure). The Inbox card and the
 * question under a task comment (MIP-3352) both draw it, so they can not drift apart.
 *
 * Answering is not opening the surface around it: a click or double-click here does not reach the
 * card or the comment bubble.
 */
export const QuestionAnswerControls = ({ question, outcome, onAnswer, savedText }: Props) => {
    const { t, locale } = useTranslation(withInbox);
    const recommended = recommendedOption(question);
    // The words under the buttons say why, or recommend something else: shown unless the solid
    // button already says all of it.
    const showRecommendation =
        question.recommendation !== "" &&
        question.recommendation.toLowerCase() !== recommended?.toLowerCase();
    const settled = outcome?.kind === "saved" || outcome?.kind === "already" ? outcome : null;
    const saving = outcome?.kind === "saving";
    // A question with no options takes a few words instead (MIP-3310). Optional like the taps.
    const [typed, setTyped] = useState("");
    const canSend = typed.trim() !== "" && !saving;
    const send = () => {
        if (canSend) onAnswer({ text: typed.trim() });
    };
    // Answering removes the button that has focus: hand focus to the answer line that replaces it
    // (only on the change, not for a card that was already settled when it appeared).
    const answerRef = useRef<HTMLElement>(null);
    const wasSettled = useRef(settled !== null);
    useEffect(() => {
        if (settled && !wasSettled.current) answerRef.current?.focus();
        wasSettled.current = settled !== null;
    }, [settled]);

    return (
        <Box
            sx={{ mt: 1 }}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
        >
            {outcome?.kind === "failed" && !outcome.refusal && (
                <Typography color="danger" level="body-xs" role="alert" sx={{ mb: 0.75 }}>
                    {t.inbox.agentQuestion.failed}
                </Typography>
            )}
            {settled ? (
                <Typography
                    ref={answerRef}
                    aria-live="polite"
                    data-testid="agent-question-answer"
                    level="body-sm"
                    tabIndex={-1}
                    startDecorator={
                        <CheckRoundedIcon sx={{ fontSize: 16, color: g.success.text }} />
                    }
                    sx={{
                        color: g.text.secondary,
                        overflowWrap: "anywhere",
                        "&:focus": { outline: "none" },
                    }}
                >
                    {settled.kind === "already"
                        ? fmt(
                              settled.where
                                  ? t.inbox.agentQuestion.alreadyWhere
                                  : t.inbox.agentQuestion.already,
                              {
                                  answer: isolateText(settled.answer, locale),
                                  where: settled.where ?? "",
                              }
                          )
                        : fmt(
                              (settled.kind === "saved" && savedText) ||
                                  t.inbox.agentQuestion.answered,
                              { answer: isolateText(settled.answer, locale) }
                          )}
                </Typography>
            ) : (
                <Stack
                    alignItems="center"
                    direction="row"
                    sx={{
                        columnGap: 1,
                        rowGap: 1,
                        flexWrap: "wrap",
                        ...invisibleHitAreaSx("& .MuiButton-root"),
                    }}
                >
                    {question.options.length === 0 && (
                        <Input
                            aria-label={t.inbox.agentQuestion.answerPlaceholder}
                            disabled={saving}
                            placeholder={t.inbox.agentQuestion.answerPlaceholder}
                            size="sm"
                            sx={{ flex: "1 1 14rem", minWidth: 0 }}
                            value={typed}
                            endDecorator={
                                <IconButton
                                    aria-label={t.inbox.agentQuestion.send}
                                    color="primary"
                                    disabled={!canSend}
                                    loading={saving}
                                    size="sm"
                                    variant="solid"
                                    onClick={send}
                                >
                                    <SendRoundedIcon sx={{ fontSize: 16 }} />
                                </IconButton>
                            }
                            slotProps={{
                                input: {
                                    // Empty, it follows the page, so the placeholder does too.
                                    dir: typed ? "auto" : undefined,
                                    autoComplete: "off",
                                    enterKeyHint: "send",
                                    maxLength: 1000,
                                    name: "agent-question-answer",
                                },
                            }}
                            onChange={(event) => setTyped(event.target.value)}
                            onKeyDown={(event) => {
                                // Enter sends; not while an IME is still composing.
                                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                                    event.preventDefault();
                                    send();
                                }
                            }}
                        />
                    )}
                    {question.options.map((option) => {
                        const isRecommended = option === recommended;
                        const chosen = saving && outcome.answer === option;
                        return (
                            <Button
                                key={option}
                                color={isRecommended ? "primary" : "neutral"}
                                disabled={saving && !chosen}
                                loading={chosen}
                                size="sm"
                                sx={{ maxWidth: "100%", textAlign: "start" }}
                                variant={isRecommended ? "solid" : "outlined"}
                                aria-label={
                                    isRecommended
                                        ? fmt(t.inbox.agentQuestion.recommendedOption, {
                                              option,
                                          })
                                        : undefined
                                }
                                startDecorator={
                                    isRecommended ? (
                                        <StarRoundedIcon sx={{ fontSize: 16 }} />
                                    ) : undefined
                                }
                                onClick={() => onAnswer(option)}
                            >
                                <bdi>{option}</bdi>
                            </Button>
                        );
                    })}
                    {showRecommendation && (
                        <Typography
                            level="body-xs"
                            startDecorator={<StarRoundedIcon sx={{ fontSize: 14 }} />}
                            sx={{ color: g.text.secondary, overflowWrap: "anywhere" }}
                        >
                            <bdi>{question.recommendation}</bdi>
                        </Typography>
                    )}
                </Stack>
            )}
            {/* The typed words stay in the box above; this says why they were not taken. */}
            {outcome?.kind === "failed" && outcome.refusal && (
                <FilterLineView line={{ refusal: outcome.refusal, action: "send" }} />
            )}
        </Box>
    );
};
