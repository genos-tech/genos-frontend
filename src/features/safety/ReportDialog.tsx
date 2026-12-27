import { useId, useState } from "react";
import {
    Box,
    FormControl,
    FormLabel,
    Link,
    Option,
    Radio,
    RadioGroup,
    Select,
    Switch,
    Textarea,
    Typography,
} from "@mui/joy";

import { toast } from "../../components/ui/feedback/toastStore";
import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { useAuth } from "../../context/authState";
import { fmt, useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { g, type } from "../../theme/tokens";
import { extractYYYYMMDDHHMM } from "../../utils/dateUtils";
import { COMMUNITY_RULES_PATH } from "../admin/legalPaths";
import { deriveBodyText } from "../channel/components/messageComposerV3Helpers";
import { useBlockList } from "./blockStore";
import { ReportIcon } from "./ReportIcon";
import { ReportQuote } from "./ReportQuote";
import type { ReportSubject, ReportTarget } from "./reportStore";
import { REPORT_NOTE_MAX, REPORT_REASONS, sendReport, type ReportReason } from "./safetyApi";
import { reasonsForSupport } from "./safetySwitch";
import { useBlockActions } from "./useBlockActions";

const TITLE = {
    message: "titleMessage",
    comment: "titleComment",
    note: "titleNote",
    person: "titlePerson",
    answer: "titleAnswer",
} as const satisfies Record<ReportSubject, string>;

type Props = { target: ReportTarget; onClose: () => void };

/**
 * Report a message, a comment, a note, a person or an answer of the Genos assistant: one reason, an
 * optional note, one tap. An answer goes to Genos support only, never to the team, and takes the
 * question with it only when the person turns that on.
 *
 * It says who will read it before it is sent. The server has the last word on that (a report about
 * a manager goes to support, whatever was picked), so the message afterwards names where it went.
 */
export const ReportDialog = ({ target, onClose }: Props) => {
    const { t } = useTranslation(withSafety);
    const r = t.safety.report;
    const { accessToken } = useAuth();
    const { block } = useBlockActions();
    const blocks = useBlockList();
    const [reason, setReason] = useState<ReportReason | null>(null);
    const [note, setNote] = useState("");
    const [toSupport, setToSupport] = useState(false);
    const [alsoBlock, setAlsoBlock] = useState(false);
    const [includeQuestion, setIncludeQuestion] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const sendToId = useId();
    const blockId = useId();
    const questionId = useId();

    const { person, quote, item } = target;
    const name = person?.userName ?? "";
    const isAnswer = item.kind === "assistant_answer";
    // Somebody the reader already blocks is not offered a second block.
    const blockable = !!person && !blocks.people.has(person.userId);
    const forcedSupport = reason !== null && reasonsForSupport().includes(reason);
    // An answer of the assistant is the one item whose reader is fixed before a reason is picked.
    const supportOnly = isAnswer || forcedSupport;

    const send = async () => {
        if (!reason) return;
        setError(null);
        const sentItem = isAnswer && includeQuestion ? { ...item, includeQuestion: true } : item;
        const res = await sendReport(accessToken, { item: sentItem, reason, note, toSupport });
        if (!res.ok) {
            setError(
                res.code === "report_limit" ? r.limit : res.status === 404 ? r.gone : r.failed
            );
            return;
        }
        onClose();
        const sent = res.data.report.goesTo === "support" ? r.sentSupport : r.sentTeam;
        if (!alsoBlock || !blockable || !person) {
            toast.success(sent);
            return;
        }
        const blockToo = async () => {
            if (!(await block(person, sent)).error) return;
            toast.warning(`${sent} ${fmt(r.notBlocked, { name })}`, {
                action: { label: r.tryAgain, onClick: () => void blockToo() },
            });
        };
        await blockToo();
    };

    return (
        <ConfirmDialog
            cancelLabel={t.common.actions.cancel}
            confirmDisabled={reason === null}
            confirmLabel={r.send}
            error={error}
            hostZIndex={target.hostZIndex}
            icon={<ReportIcon sx={{ color: g.danger.text }} />}
            title={r[TITLE[target.subject]]}
            open
            onClose={onClose}
            onConfirm={send}
        >
            {(name || quote) && (
                <ReportQuote
                    author={isAnswer ? "Genos" : name}
                    text={typeof quote?.body === "string" ? quote.body : bodyText(quote?.body)}
                    time={quote?.tsSent ? extractYYYYMMDDHHMM(quote.tsSent) : undefined}
                />
            )}
            <RadioGroup
                aria-label={r.reasonLabel}
                sx={{ mt: 1.5, "--RadioGroup-gap": "0px" }}
                value={reason ?? ""}
                onChange={(event) => setReason(event.target.value as ReportReason)}
            >
                {REPORT_REASONS.map((value) => (
                    <Radio
                        key={value}
                        label={r.reasons[value]}
                        size="sm"
                        sx={{ alignItems: "center", color: g.text.primary }}
                        value={value}
                        slotProps={{
                            // The whole row answers a tap, not only the circle.
                            label: { sx: { flex: 1, py: { xs: 1.5, md: 0.75 } } },
                        }}
                    />
                ))}
            </RadioGroup>
            <Link
                href={COMMUNITY_RULES_PATH}
                rel="noopener noreferrer"
                target="_blank"
                underline="always"
                sx={{
                    ...type("body-sm"),
                    alignSelf: "flex-start",
                    color: g.link.default,
                    minHeight: { xs: 44, md: 28 },
                    textUnderlineOffset: "2px",
                }}
            >
                {r.rules}
            </Link>
            <FormControl sx={{ mt: 1 }}>
                <FormLabel>{r.noteLabel}</FormLabel>
                <Textarea
                    maxRows={4}
                    minRows={1}
                    placeholder={r.notePlaceholder}
                    size="sm"
                    // Joy puts the end padding on the textarea, so it would change sides
                    // with the text's direction. On the box it stays on both.
                    sx={{ paddingInlineEnd: "var(--Textarea-paddingInline)" }}
                    value={note}
                    slotProps={{
                        textarea: {
                            maxLength: REPORT_NOTE_MAX,
                            // Typed text reads in its own direction. An empty field must not:
                            // `auto` makes it left to right, the placeholder too, in Arabic.
                            dir: note ? "auto" : undefined,
                            sx: { paddingInlineEnd: 0 },
                        },
                    }}
                    onChange={(event) => setNote(event.target.value)}
                />
            </FormControl>
            <Row>
                <Typography id={sendToId} sx={{ ...type("body-sm"), color: g.text.primary }}>
                    {r.sendTo}
                </Typography>
                <Select
                    disabled={supportOnly}
                    size="sm"
                    slotProps={{ button: { "aria-labelledby": sendToId } }}
                    sx={{ minWidth: 160, minHeight: { xs: 44, md: 32 } }}
                    value={supportOnly || toSupport ? "support" : "team"}
                    onChange={(_, value) => setToSupport(value === "support")}
                >
                    <Option value="team">{r.team}</Option>
                    <Option value="support">{r.support}</Option>
                </Select>
            </Row>
            <Typography
                aria-live="polite"
                sx={{ ...type("body-xs"), mt: 0.5, color: g.text.secondary }}
            >
                {isAnswer ? (
                    r.answerSupportOnly
                ) : (
                    <>
                        {forcedSupport && `${r.alwaysSupport} `}
                        {name ? fmt(r.whoSeesPerson, { name }) : r.whoSees}
                    </>
                )}
            </Typography>
            {isAnswer && (
                <SwitchRow
                    checked={includeQuestion}
                    hint={r.includeQuestionHint}
                    id={questionId}
                    label={r.includeQuestion}
                    onChange={setIncludeQuestion}
                />
            )}
            {blockable && (
                <SwitchRow
                    checked={alsoBlock}
                    hint={r.alsoBlockHint}
                    id={blockId}
                    label={fmt(r.alsoBlock, { name })}
                    onChange={setAlsoBlock}
                />
            )}
        </ConfirmDialog>
    );
};

// The composer's own flat text of a body, so the quote reads as the message does.
const bodyText = (body: readonly unknown[] | undefined): string =>
    body ? deriveBodyText(body as Parameters<typeof deriveBodyText>[0]) : "";

const Row = ({ children, divider }: { children: React.ReactNode; divider?: boolean }) => (
    <Box
        sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            mt: 1.5,
            ...(divider && { pt: 1.5, borderTop: "1px solid", borderColor: g.border.subtle }),
        }}
    >
        {children}
    </Box>
);

/** A choice under its own line: what it does, a short hint, and the switch. */
const SwitchRow = ({
    checked,
    hint,
    id,
    label,
    onChange,
}: {
    checked: boolean;
    hint: string;
    id: string;
    label: string;
    onChange: (checked: boolean) => void;
}) => (
    <Row divider>
        <Box sx={{ minWidth: 0 }}>
            <Typography
                component="label"
                htmlFor={id}
                sx={{ ...type("body-sm"), color: g.text.primary, overflowWrap: "anywhere" }}
            >
                {label}
            </Typography>
            <Typography id={`${id}-hint`} sx={{ ...type("body-xs"), color: g.text.secondary }}>
                {hint}
            </Typography>
        </Box>
        <Switch
            checked={checked}
            slotProps={{ input: { id, "aria-describedby": `${id}-hint` } }}
            onChange={(event) => onChange(event.target.checked)}
        />
    </Row>
);

export default ReportDialog;
