import { useState } from "react";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import { Box, IconButton, Textarea } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { toast } from "../../../components/ui/feedback/toastStore";
import { touchTargetSx } from "../../../components/ui/touchTargets";
import { fmt, useTranslation } from "../../../i18n";
import { withHuddle } from "../../../i18n/sections/huddle";
import { channelService } from "../../../services/channel/channelService";
import { isImeComposing } from "../../../utils/ime";

/** What was typed and not sent, per chat: closing the full view does not lose it. */
const drafts = new Map<string, string>();

const paragraphs = (text: string) =>
    text.split("\n").map((line) => ({
        type: "paragraph",
        content: line ? [{ type: "text", text: line, styles: {} }] : [],
    }));

type Props = { channelId: string; chatName: string; onSent: () => void };

/** The box to send from: plain text. Enter sends, Shift+Enter starts a new line. */
export const ChatComposer = ({ channelId, chatName, onSent }: Props) => {
    const words = useTranslation(withHuddle).t.huddle.chat;
    const [text, setText] = useState(() => drafts.get(channelId) ?? "");
    const [sending, setSending] = useState(false);

    const write = (value: string) => {
        drafts.set(channelId, value);
        setText(value);
    };
    const send = async () => {
        const body = text.trim();
        if (!body || sending) return;
        setSending(true);
        try {
            await channelService.send(channelId, paragraphs(body), { bodyText: body });
            write("");
            onSent();
        } catch {
            // The text stays in the box.
            toast.error(words.sendFailed, { id: "huddle" });
        } finally {
            setSending(false);
        }
    };

    const label = fmt(words.message, { chat: chatName });
    return (
        <Box
            component="form"
            sx={{ display: "flex", alignItems: "flex-end", gap: 0.75, flexShrink: 0 }}
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
        >
            <Textarea
                maxRows={4}
                minRows={1}
                placeholder={label}
                readOnly={sending}
                slotProps={{ textarea: { "aria-label": label, dir: "auto" } }}
                sx={{ flex: 1, minWidth: 0 }}
                value={text}
                onChange={(event) => write(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.shiftKey || isImeComposing(event)) return;
                    event.preventDefault();
                    void send();
                }}
            />
            <AppTooltip title={words.send}>
                <IconButton
                    aria-label={words.send}
                    color="primary"
                    disabled={!text.trim()}
                    loading={sending}
                    sx={touchTargetSx("&")}
                    type="submit"
                    variant="solid"
                >
                    <SendRoundedIcon />
                </IconButton>
            </AppTooltip>
        </Box>
    );
};
