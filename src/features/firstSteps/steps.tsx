/** The pages of the first steps (MIP-4187), each one given what it shows. */
import { useState, type Ref } from "react";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { Box, Button, Link, Stack, Typography } from "@mui/joy";
import { Link as RouterLink } from "react-router-dom";

import { visuallyHidden } from "../../components/ui/a11y/visuallyHidden";
import { fmt, useTranslation } from "../../i18n";
import { withFirstSteps } from "../../i18n/sections/firstSteps";
import { withSettings } from "../../i18n/sections/settings";
import { withTasks } from "../../i18n/sections/tasks";
import { g } from "../../theme/tokens";
import { ClaudeUse, JOB_KINDS, JobKind } from "../../utils/firstSteps";
import {
    CLAUDE_CODE_ABOUT_URL,
    CLAUDE_CODE_SETUP_COMMAND,
    CLAUDE_CODE_SIGN_IN_COMMAND,
    CLAUDE_DIRECTORY_URL,
    PLUGIN_COMMANDS,
    PLUGIN_MARKETPLACE,
    VS_CODE_PLUGINS_COMMAND,
} from "../../utils/mcpConnect";
import { formatRelativeAge } from "../tasks/utils/relativeAge";
import type { FirstRecord, FirstStepsApp } from "./firstStepsApi";
import {
    Actions,
    Card,
    Choice,
    CopyBlock,
    CopyRow,
    Lead,
    Note,
    QuietButton,
    StepHeading,
    WaitLine,
} from "./parts";

const APP_NAMES: Record<Exclude<FirstStepsApp, null>, string> = {
    claude: "Claude",
    chatgpt: "ChatGPT",
};

type HeadingProps = { headingRef: Ref<HTMLHeadingElement> };

/** Shown after a long wait: what usually went wrong, and the guide. Never an error. */
const Help = ({ text }: { text: string }) => {
    const { t } = useTranslation(withFirstSteps);
    return (
        <Note>
            {text}{" "}
            <Link href="/docs/quick-start" rel="noopener noreferrer" target="_blank">
                {t.firstSteps.guideLink}
            </Link>
        </Note>
    );
};

export const WhereStep = ({
    headingRef,
    onPick,
    onNone,
    onSkip,
}: HeadingProps & {
    onPick: (use: ClaudeUse) => void;
    onNone: () => void;
    onSkip: () => void;
}) => {
    const { t } = useTranslation(withFirstSteps);
    const s = t.firstSteps;
    return (
        <>
            <StepHeading ref={headingRef}>{s.whereTitle}</StepHeading>
            <Lead>{s.whereLead}</Lead>
            <Stack spacing={1.25}>
                <Choice note={s.whereAppNote} title={s.whereApp} onClick={() => onPick("app")} />
                <Choice
                    note={s.whereCodeNote}
                    title={s.whereCode}
                    onClick={() => onPick("code")}
                />
                <Choice note={s.whereNoneNote} title={s.whereNone} onClick={onNone} />
            </Stack>
            {/* The way out for someone who does not know these names (Ken, 2027-01-02). The
                first choice is safe for them: the four commands of the second only all work in
                a terminal, and a connector added in claude.ai reaches Claude Code everywhere. */}
            <Typography level="body-sm" sx={{ color: g.text.secondary, mt: 1.5 }}>
                {s.whereUnsure}{" "}
                <Link href={CLAUDE_CODE_ABOUT_URL} rel="noopener noreferrer" target="_blank">
                    {s.whereCodeAbout}
                    <OpenInNewRoundedIcon
                        aria-hidden="true"
                        sx={{ fontSize: 14, ml: 0.25, verticalAlign: "text-bottom" }}
                    />
                </Link>
            </Typography>
            <Actions>
                <QuietButton onClick={onSkip}>{s.skip}</QuietButton>
            </Actions>
        </>
    );
};

export const ConnectStep = ({
    headingRef,
    use,
    connected,
    app,
    trialEnds,
    slow,
    onNext,
    onBack,
    onSkip,
}: HeadingProps & {
    use: ClaudeUse;
    connected: boolean;
    app: FirstStepsApp;
    /** The end of the free month as a date in words, or null when there is none to say. */
    trialEnds: string | null;
    slow: boolean;
    onNext: () => void;
    onBack: () => void;
    onSkip: () => void;
}) => {
    const { t } = useTranslation(withFirstSteps, withSettings);
    const s = t.firstSteps;
    const ai = t.settings.connectedApps.connectAi;
    const vsCode = fmt(t.settings.connectedApps.connect.claudeCodeVsCode, {
        command: VS_CODE_PLUGINS_COMMAND,
    });
    return (
        <>
            <StepHeading ref={headingRef}>{s.connectTitle}</StepHeading>
            <Lead>
                {s.connectLead}
                {trialEnds && <> {fmt(s.connectTrial, { date: trialEnds })}</>}
            </Lead>
            {use === "app" ? (
                <>
                    <Card title={s.appOpenTitle}>
                        <Note>{s.appOpenNote}</Note>
                        <Button
                            component="a"
                            href={CLAUDE_DIRECTORY_URL}
                            rel="noopener noreferrer"
                            sx={{ minHeight: g.control.lg }}
                            target="_blank"
                            endDecorator={
                                <OpenInNewRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
                            }
                        >
                            {s.appOpenButton}
                        </Button>
                    </Card>
                    <Card title={s.appAllowTitle}>
                        <Typography level="body-sm" sx={{ color: g.text.secondary }}>
                            {s.appAllowNote}
                        </Typography>
                    </Card>
                    {/* Without it the Claude app rarely records by itself (MIP-4200). The line
                        and where to paste it are the ones Settings shows. */}
                    <Card title={s.appPasteTitle}>
                        <CopyBlock ariaLabel={ai.prefCopyAria} text={ai.prefText} plain />
                        <Typography level="body-sm" sx={{ color: g.text.secondary, mt: 1.25 }}>
                            {ai.prefWhereClaudeDesktop}
                        </Typography>
                    </Card>
                </>
            ) : (
                <>
                    <Card title={s.codePasteTitle}>
                        <CopyBlock
                            ariaLabel={`${s.copy}: ${PLUGIN_COMMANDS[0]}`}
                            text={PLUGIN_COMMANDS[0]}
                        />
                        <Typography level="body-sm" sx={{ color: g.text.secondary, my: 1.25 }}>
                            {ai.claudeCodeThen}
                        </Typography>
                        <CopyBlock
                            ariaLabel={`${s.copy}: ${PLUGIN_COMMANDS[1]}`}
                            text={PLUGIN_COMMANDS[1]}
                        />
                        <Typography
                            level="body-sm"
                            sx={{
                                borderTop: `1px solid ${g.border.subtle}`,
                                color: g.text.secondary,
                                mt: 1.75,
                                mb: 1.25,
                                pt: 1.5,
                            }}
                        >
                            {vsCode}
                        </Typography>
                        <CopyBlock
                            ariaLabel={`${s.copy}: ${PLUGIN_MARKETPLACE}`}
                            text={PLUGIN_MARKETPLACE}
                        />
                    </Card>
                    <Card title={s.codeSignInTitle}>
                        <CopyBlock
                            ariaLabel={s.copySignInAria}
                            text={CLAUDE_CODE_SIGN_IN_COMMAND}
                        />
                        <Typography level="body-sm" sx={{ color: g.text.secondary, mt: 1.25 }}>
                            {s.codeSignInNote}
                        </Typography>
                    </Card>
                    <Card title={s.codeSetupTitle}>
                        <CopyBlock ariaLabel={s.copySetupAria} text={CLAUDE_CODE_SETUP_COMMAND} />
                    </Card>
                </>
            )}
            {connected ? (
                <>
                    <WaitLine done>
                        {app ? fmt(s.connected, { app: APP_NAMES[app] }) : s.connectedAny}
                    </WaitLine>
                    <Actions>
                        <Button sx={{ minHeight: g.control.lg }} onClick={onNext}>
                            {s.next}
                        </Button>
                        <QuietButton onClick={onBack}>{s.back}</QuietButton>
                    </Actions>
                </>
            ) : (
                <>
                    <WaitLine note={s.waitingConnectNote}>{s.waitingConnect}</WaitLine>
                    {slow && <Help text={use === "app" ? s.helpConnectApp : s.helpConnectCode} />}
                    <Actions>
                        <QuietButton onClick={onBack}>{s.back}</QuietButton>
                        <QuietButton onClick={onSkip}>{s.skip}</QuietButton>
                    </Actions>
                </>
            )}
        </>
    );
};

export const JobStep = ({
    headingRef,
    use,
    work,
    slow,
    onWork,
    onSkip,
}: HeadingProps & {
    use: ClaudeUse;
    work: JobKind;
    slow: boolean;
    onWork: (work: JobKind) => void;
    onSkip: () => void;
}) => {
    const { t } = useTranslation(withFirstSteps);
    const s = t.firstSteps;
    return (
        <>
            <StepHeading ref={headingRef}>{s.jobTitle}</StepHeading>
            <Lead>
                {s.jobLead}
                {use === "code" && <> {s.jobLeadAlone}</>}
            </Lead>
            <Stack
                aria-label={s.workAria}
                direction="row"
                flexWrap="wrap"
                role="group"
                spacing={1}
                sx={{ mb: 1.5 }}
                useFlexGap
            >
                {JOB_KINDS.map((kind) => (
                    <Button
                        key={kind}
                        aria-pressed={kind === work}
                        color={kind === work ? "primary" : "neutral"}
                        size="sm"
                        sx={{ borderRadius: g.radius.full, minHeight: g.control.lg }}
                        variant={kind === work ? "soft" : "outlined"}
                        onClick={() => onWork(kind)}
                    >
                        {s.work[kind]}
                    </Button>
                ))}
            </Stack>
            <Card>
                <Box component="ul" sx={{ m: 0, p: 0 }}>
                    {s.jobs[work].map((job) => (
                        <CopyRow key={job} ariaLabel={fmt(s.copyJobAria, { job })} text={job} />
                    ))}
                </Box>
            </Card>
            <WaitLine note={s.waitingRecordNote}>{s.waitingRecord}</WaitLine>
            {slow && <Help text={s.helpRecord} />}
            <Actions>
                <QuietButton onClick={onSkip}>{s.skip}</QuietButton>
            </Actions>
        </>
    );
};

const StepDot = ({ done }: { done: boolean }) => (
    <Box
        aria-hidden="true"
        sx={{
            bgcolor: done ? g.success.solid : "transparent",
            border: `1.6px solid ${done ? g.success.solid : g.text.tertiary}`,
            borderRadius: g.radius.full,
            flexShrink: 0,
            height: 13,
            mt: "0.2rem",
            width: 13,
        }}
    />
);

export const DoneStep = ({
    headingRef,
    record,
    href,
    onLeave,
}: HeadingProps & { record: FirstRecord; href: string; onLeave: () => void }) => {
    const { t, locale } = useTranslation(withFirstSteps, withTasks);
    const s = t.firstSteps;
    const name = record.app ? APP_NAMES[record.app] : null;
    const counts = (
        [
            [record.counts.tasks, s.countTasks],
            [record.counts.steps, s.countSteps],
            [record.counts.notes, s.countNotes],
            [record.counts.decisions, s.countDecisions],
        ] as const
    )
        .filter(([n]) => n > 0)
        .map(([n, message]) => fmt(message, { n }))
        .join(s.countJoin);
    const when = formatRelativeAge(record.at, t.tasks.activity, Date.now(), locale);
    return (
        <>
            <StepHeading ref={headingRef}>
                {name ? fmt(s.doneTitle, { app: name }) : s.doneTitleAny}
            </StepHeading>
            <Lead>{record.kind === "task" ? s.doneLead : s.doneLeadNote}</Lead>
            <Card>
                {record.display_id && (
                    <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                        {record.display_id}
                    </Typography>
                )}
                {/* `bdi`: the record's own direction, on the page's side of the card. */}
                <Typography
                    component="h2"
                    level="title-md"
                    sx={{ mb: 0.75, overflowWrap: "anywhere" }}
                >
                    <bdi>{record.title}</bdi>
                </Typography>
                {record.steps.length > 0 && (
                    <Box component="ul" sx={{ m: 0, p: 0 }}>
                        {record.steps.map((step, i) => (
                            <Box
                                // The titles may repeat; the order is the server's.
                                key={i}
                                component="li"
                                sx={{
                                    borderTop: `1px solid ${g.border.subtle}`,
                                    display: "flex",
                                    gap: 1.25,
                                    listStyle: "none",
                                    py: 0.875,
                                }}
                            >
                                <StepDot done={step.done} />
                                <Typography
                                    level="body-md"
                                    sx={{ minWidth: 0, overflowWrap: "anywhere" }}
                                >
                                    <bdi>{step.title}</bdi>
                                </Typography>
                                <Box component="span" sx={visuallyHidden}>
                                    {step.done ? s.stepDone : s.stepOpen}
                                </Box>
                            </Box>
                        ))}
                    </Box>
                )}
                {record.preview && (
                    <Typography
                        level="body-sm"
                        sx={{ color: g.text.secondary, overflowWrap: "anywhere" }}
                    >
                        <bdi>{record.preview}</bdi>
                    </Typography>
                )}
                {counts && (
                    <Typography level="body-xs" sx={{ color: g.text.secondary, mt: 1 }}>
                        {name
                            ? fmt(s.summary, { counts, app: name, when })
                            : fmt(s.summaryAny, { counts, when })}
                    </Typography>
                )}
            </Card>
            <Actions>
                {/* A real link; it replaces this page, so "back" does not reopen it. */}
                <Button
                    component={RouterLink}
                    sx={{ minHeight: g.control.lg }}
                    to={href}
                    replace
                    onClick={onLeave}
                >
                    {s.open}
                </Button>
            </Actions>
            <Box sx={{ mt: 2.75 }}>
                <Card title={s.tomorrowTitle}>
                    <Note>{s.tomorrowNote}</Note>
                    <CopyBlock ariaLabel={s.copyQuestionAria} text={s.tomorrowQuestion} plain />
                </Card>
            </Box>
        </>
    );
};

export const LookStep = ({
    headingRef,
    onDemo,
    onWrite,
    onUseClaude,
}: HeadingProps & {
    onDemo: () => void;
    onWrite: () => Promise<void>;
    onUseClaude: () => void;
}) => {
    const { t } = useTranslation(withFirstSteps);
    const s = t.firstSteps;
    // The demo is another account: opening it ends this sign-in, so the page says so first.
    const [asking, setAsking] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [opening, setOpening] = useState(false);
    return (
        <>
            <StepHeading ref={headingRef}>{s.lookTitle}</StepHeading>
            <Lead>{s.lookLead}</Lead>
            <Stack spacing={1.25}>
                {asking ? (
                    <Card title={s.demo}>
                        <Typography level="body-sm" role="alert" sx={{ color: g.text.secondary }}>
                            {s.demoConfirm}
                        </Typography>
                        <Actions>
                            <Button
                                loading={leaving}
                                sx={{ minHeight: g.control.lg }}
                                onClick={() => {
                                    setLeaving(true);
                                    onDemo();
                                }}
                            >
                                {s.demo}
                            </Button>
                            {/* Focus lands here: pressing Enter twice must not sign out. */}
                            <QuietButton autoFocus onClick={() => setAsking(false)}>
                                {s.cancel}
                            </QuietButton>
                        </Actions>
                    </Card>
                ) : (
                    <Choice note={s.demoNote} title={s.demo} onClick={() => setAsking(true)} />
                )}
                <Choice
                    loading={opening}
                    note={s.writeNote}
                    title={s.write}
                    onClick={() => {
                        setOpening(true);
                        void onWrite();
                    }}
                />
            </Stack>
            <Actions>
                <QuietButton onClick={onUseClaude}>{s.useClaude}</QuietButton>
            </Actions>
        </>
    );
};
