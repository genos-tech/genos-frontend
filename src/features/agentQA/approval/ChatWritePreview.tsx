// The body of a chat write's approval card (MIP-3519): who receives the message, who is
// notified, and the words as they will be stored. The heading and the buttons are the
// `ApprovalCard`'s. Visible text stays short; the longer half is an `InfoTip`, which a tap
// opens too.

import type { ReactNode } from "react";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import { Box, Typography } from "@mui/joy";

import { InfoTip } from "../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import { extractYYYYMMDDHHMM } from "../../../utils/dateUtils";
import { mentionedIn, messageLines, type ChatCardFacts } from "./chatCardFacts";

/** The most names the server lists (`NAMES_SHOWN`). An older one sends no total for those not told. */
const NAMES_SENT = 5;

const secondary = { color: g.text.secondary, overflowWrap: "anywhere" } as const;

/** A message's words in a box. `tone` colours the two sides of an edit. */
const Words = ({
    as,
    label,
    tone,
    children,
}: {
    as?: "del" | "ins";
    label?: string;
    tone?: "old" | "new";
    children: string;
}) => {
    const colours = tone === "old" ? g.danger : tone === "new" ? g.success : undefined;
    return (
        <Box
            aria-label={label}
            component={as ?? "div"}
            role="group"
            // Focusable so a long one can be scrolled from the keyboard.
            tabIndex={0}
            sx={{
                display: "block",
                maxHeight: 260,
                overflowY: "auto",
                px: 1,
                py: 0.75,
                borderRadius: g.radius.sm,
                border: "1px solid",
                borderColor: colours?.border ?? g.border.default,
                background: colours?.subtle ?? g.surface.default,
                color: tone === "old" ? g.text.secondary : g.text.primary,
                textDecoration: tone === "old" ? "line-through" : "none",
                fontSize: "0.875rem",
                lineHeight: 1.45,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
            }}
        >
            <Box component="span" dir="auto" sx={{ display: "block" }}>
                {children}
            </Box>
        </Box>
    );
};

const Note = ({ children }: { children: ReactNode }) => (
    <Typography level="body-xs" sx={secondary}>
        {children}
    </Typography>
);

export const ChatWritePreview = ({
    chat,
    proposed,
    editing,
}: {
    chat: ChatCardFacts;
    /** The model's text: shown only if the server sent no blocks, never a blank approval. */
    proposed?: string;
    /** The new text is in the editor below, so it is not repeated here. */
    editing: boolean;
}) => {
    const { t } = useTranslation();
    const s = t.agentApproval.chatWrite;
    const { action, message, thread, notifies } = chat;
    const separator = t.agentApproval.undo.listSeparator;

    const where: ReactNode[] = [];
    if (chat.chatName) {
        where.push(
            <Box key="name" component="bdi" sx={{ fontWeight: 600, color: g.text.primary }}>
                {chat.chatName}
            </Box>
        );
    }
    if (chat.chatType) where.push(t.spotlight.entitySubtitle[chat.chatType]);
    // A direct message is one person: the name says it.
    if (chat.peopleCount !== undefined && chat.chatType !== "dm") {
        where.push(fmt(s.people, { count: chat.peopleCount }));
    }

    const files = message?.files ?? 0;
    const oldWords = message ? messageLines(message.blocks, files) || (message.text ?? "") : "";
    const newWords = messageLines(chat.blocks) || (chat.outOfDate ? "" : (proposed ?? ""));

    // The editor holds the model's markdown, where a mention's label need not be who it
    // mentions: keep the names the server resolved in sight.
    const proposedMentions = editing ? mentionedIn(chat.blocks) : [];
    const { mentionedNotInChat, mentionedNotInChatCount: allNotTold } = chat;
    // With no total, a full list may have been cut short.
    const cutShort = allNotTold === undefined && mentionedNotInChat.length >= NAMES_SENT;
    const moreNotTold = (allNotTold ?? 0) - mentionedNotInChat.length;
    const notTold = mentionedNotInChat.join(separator) + (cutShort ? `${separator}…` : "");
    const [notInChatLead, notInChatTail] = s.notInChat.split("{names}");

    // A code this client has no words for (a newer server) leaves the server's sentence.
    const reasons: Record<string, string> = s.outOfDateReasons;
    const code = chat.outOfDateCode;
    const reason =
        code && Object.prototype.hasOwnProperty.call(reasons, code) ? reasons[code] : undefined;

    let told: ReactNode = null;
    if (action === "send" && notifies) {
        const rest = notifies.count - notifies.names.length;
        told = (
            <Typography level="body-xs" sx={secondary}>
                <InfoTip title={thread ? s.notifiesThreadHint : s.notifiesChatHint}>
                    {notifies.count === 0
                        ? s.notifiesNobody
                        : fmt(s.notifies, { count: notifies.count })}
                </InfoTip>
                {notifies.count > 0 && notifies.names.length > 0 ? (
                    <>
                        {": "}
                        <bdi>{notifies.names.join(separator)}</bdi>
                        {rest > 0 ? (
                            <>
                                {" "}
                                {/* Left to right, or "+2" reads "2+" in Arabic. */}
                                <bdi dir="ltr">+{rest}</bdi>
                            </>
                        ) : null}
                    </>
                ) : null}
            </Typography>
        );
    }

    return (
        <Box
            data-testid="chat-write-card"
            sx={{ display: "flex", flexDirection: "column", gap: 0.5, mb: 0.75, minWidth: 0 }}
        >
            {where.length > 0 ? (
                <Typography level="body-sm" sx={secondary}>
                    {action === "send" ? `${s.to} ` : null}
                    {where.map((part, i) => (
                        <Box key={i} component="span">
                            {i > 0 ? " · " : null}
                            {part}
                        </Box>
                    ))}
                </Typography>
            ) : null}

            {told}

            {chat.mentionedNotInChat.length > 0 ? (
                <Typography level="body-xs" sx={{ ...secondary, color: g.warning.text }}>
                    {notInChatLead}
                    {moreNotTold > 0 ? (
                        <>
                            <bdi>{notTold}</bdi> <bdi dir="ltr">+{moreNotTold}</bdi>
                        </>
                    ) : (
                        notTold
                    )}
                    {notInChatTail}
                </Typography>
            ) : null}

            {thread ? (
                <Box
                    sx={{
                        borderInlineStart: "2px solid",
                        borderColor: g.border.default,
                        paddingInlineStart: 1,
                        minWidth: 0,
                    }}
                >
                    <Note>
                        <Box component="span" sx={{ fontWeight: 600 }}>
                            {s.inThread}
                        </Box>
                        {thread.senderName ? (
                            <>
                                {" · "}
                                <bdi>{thread.senderName}</bdi>
                            </>
                        ) : null}
                    </Note>
                    {thread.text ? (
                        <Typography
                            dir="auto"
                            level="body-xs"
                            sx={{
                                ...secondary,
                                display: "-webkit-box",
                                WebkitBoxOrient: "vertical",
                                WebkitLineClamp: 2,
                                overflow: "hidden",
                            }}
                        >
                            {thread.text}
                        </Typography>
                    ) : null}
                </Box>
            ) : null}

            {message?.sentAt ? (
                <Note>{fmt(s.sentAt, { time: extractYYYYMMDDHHMM(message.sentAt) })}</Note>
            ) : null}

            {action === "edit" ? (
                <>
                    {oldWords ? (
                        <Words as="del" label={t.agentApproval.blockBefore} tone="old">
                            {oldWords}
                        </Words>
                    ) : null}
                    {!editing && newWords ? (
                        <Words as="ins" label={t.agentApproval.blockAfter} tone="new">
                            {newWords}
                        </Words>
                    ) : null}
                </>
            ) : null}

            {action === "send" && !editing && newWords ? <Words>{newWords}</Words> : null}

            {action === "delete" && oldWords ? <Words>{oldWords}</Words> : null}

            {files > 0 ? <Note>{fmt(s.files, { count: files })}</Note> : null}

            {action === "delete" && message?.replyCount ? (
                <Typography level="body-xs" sx={{ ...secondary, color: g.warning.text }}>
                    <InfoTip title={s.repliesStay}>
                        {fmt(s.startsThread, { count: message.replyCount })}
                    </InfoTip>
                </Typography>
            ) : null}

            {proposedMentions.length > 0 ? (
                <Note>{fmt(s.proposedMentions, { names: proposedMentions.join(separator) })}</Note>
            ) : null}

            {editing ? <Note>{s.typedName}</Note> : null}

            {chat.outOfDate ? (
                <Box
                    role="status"
                    sx={{
                        px: 1,
                        py: 0.5,
                        borderRadius: g.radius.sm,
                        border: "1px solid",
                        borderColor: g.danger.border,
                        background: g.danger.subtle,
                    }}
                >
                    <Typography level="body-sm" sx={{ color: g.danger.text, fontWeight: 600 }}>
                        {s.outOfDate[action]}
                    </Typography>
                    {reason ? (
                        <Typography level="body-xs" sx={secondary}>
                            {reason}
                        </Typography>
                    ) : (
                        // The server's own sentence, in English.
                        <Typography dir="ltr" lang="en" level="body-xs" sx={secondary}>
                            {chat.outOfDate}
                        </Typography>
                    )}
                </Box>
            ) : action === "edit" ? (
                <Note>
                    <InfoTip title={s.editHint}>{s.oldTextNotKept}</InfoTip>
                </Note>
            ) : action === "delete" ? (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                    <BlockRoundedIcon sx={{ fontSize: 16, color: g.danger.text }} />
                    <Typography level="body-sm" sx={{ color: g.danger.text, fontWeight: 600 }}>
                        <InfoTip title={s.deleteHint}>{s.cannotUndo}</InfoTip>
                    </Typography>
                </Box>
            ) : null}
        </Box>
    );
};
