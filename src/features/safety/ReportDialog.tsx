import { useId, useState } from "react";
import {
    Box,
    FormControl,
    FormLabel,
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
import { deriveBodyText } from "../channel/components/messageComposerV3Helpers";
import { ReportIcon } from "./ReportIcon";
import { ReportQuote } from "./ReportQuote";
import type { ReportSubject, ReportTarget } from "./reportStore";
import {
    blockPerson,
    REPORT_NOTE_MAX,
    REPORT_REASONS,
    sendReport,
    unblockPerson,
    type ReportReason,
} from "./safetyApi";
import { reasonsForSupport } from "./safetySwitch";

const TITLE = {
    message: "titleMessage",
    comment: "titleComment",
    note: "titleNote",
    person: "titlePerson",
} as const satisfies Record<ReportSubject, string>;

/** A comment inside a note or a task's text: the server sends every one of them to support. */
const ALWAYS_SUPPORT = new Set(["note_comment", "task_body_comment"]);

type Props = { target: ReportTarget; onClose: () => void };

/**
 * Report a message, a comment, a note or a person: one reason, an optional note, one tap.
 *
 * It says who will read it before it is sent. The server has the last word on that (a report about
 * a manager goes to support, whatever was picked), so the message afterwards names where it went.
 */
export const ReportDialog = ({ target, onClose }: Props) => {
    const { t } = useTranslation(withSafety);
    const r = t.safety.report;
    const { accessToken } = useAuth();
    const [reason, setReason] = useState<ReportReason | null>(null);
    const [note, setNote] = useState("");
    const [toSupport, setToSupport] = useState(false);
    const [alsoBlock, setAlsoBlock] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const sendToId = useId();
    const blockId = useId();

    const { person, quote, item } = target;
    const name = person?.userName ?? "";
    const forcedSupport =
        ALWAYS_SUPPORT.has(item.kind) || (reason !== null && reasonsForSupport().includes(reason));

    const send = async () => {
        if (!reason) return;
        setError(null);
        const res = await sendReport(accessToken, { item, reason, note, toSupport });
        if (!res.ok) {
            setError(
                res.code === "report_limit" ? r.limit : res.status === 404 ? r.gone : r.failed
            );
            return;
        }
        onClose();
        const sent = res.data.report.goesTo === "support" ? r.sentSupport : r.sentTeam;
        if (!alsoBlock || !person) {
            toast.success(sent);
            return;
        }
        const undo = async () => {
            const undone = await unblockPerson(accessToken, person.userId);
            if (undone.ok) toast.neutral(fmt(r.unblocked, { name }));
            else toast.error(fmt(r.unblockFailed, { name }));
        };
        const block = async () => {
            if ((await blockPerson(accessToken, person.userId)).ok) {
                toast.success(`${sent} ${fmt(r.blockedToo, { name })}`, {
                    action: { label: r.undoBlock, onClick: () => void undo() },
                });
            } else {
                toast.warning(`${sent} ${fmt(r.notBlocked, { name })}`, {
                    action: { label: r.tryAgain, onClick: () => void block() },
                });
            }
        };
        await block();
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
                    author={name}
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
                    disabled={forcedSupport}
                    size="sm"
                    slotProps={{ button: { "aria-labelledby": sendToId } }}
                    sx={{ minWidth: 160, minHeight: { xs: 44, md: 32 } }}
                    value={forcedSupport || toSupport ? "support" : "team"}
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
                {forcedSupport && `${r.alwaysSupport} `}
                {name ? fmt(r.whoSeesPerson, { name }) : r.whoSees}
            </Typography>
            {person && (
                <Row divider>
                    <Box sx={{ minWidth: 0 }}>
                        <Typography
                            component="label"
                            htmlFor={blockId}
                            sx={{
                                ...type("body-sm"),
                                color: g.text.primary,
                                overflowWrap: "anywhere",
                            }}
                        >
                            {fmt(r.alsoBlock, { name })}
                        </Typography>
                        <Typography
                            id={`${blockId}-hint`}
                            sx={{ ...type("body-xs"), color: g.text.secondary }}
                        >
                            {r.alsoBlockHint}
                        </Typography>
                    </Box>
                    <Switch
                        checked={alsoBlock}
                        slotProps={{
                            input: { id: blockId, "aria-describedby": `${blockId}-hint` },
                        }}
                        onChange={(event) => setAlsoBlock(event.target.checked)}
                    />
                </Row>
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

export default ReportDialog;
