/* eslint-disable @typescript-eslint/no-explicit-any -- the composer's editor, as everywhere */
import { useEffect } from "react";
import { Box, Button, Typography } from "@mui/joy";

import {
    replaceBlocksSafely,
    sanitizeBlocksForEditor,
} from "../../../components/editors/safeBlocks";
import {
    hasSendableContent,
    isBlankParagraph,
} from "../../../components/editors/utils/messageBlocks";
import { touchTargetSx } from "../../../components/ui/touchTargets";
import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import {
    appDraftKey,
    discardAppDraft,
    markAppDraftUsed,
    refreshAppDrafts,
    releaseAppDraft,
    useAppDraft,
    useAppDraftUsed,
} from "./appDraftStore";
import { draftPreview } from "./draftText";

const APP_NAMES: Record<string, string> = { claude: "Claude", chatgpt: "ChatGPT" };

/** Ids are the editor's own: a draft's blocks get new ones, so none can collide. */
const withoutIds = (blocks: any[]): any[] =>
    blocks.map(({ id: _id, children, ...block }) => ({
        ...block,
        ...(children ? { children: withoutIds(children) } : {}),
    }));

/** Put the draft in the box: in place of nothing, or under what is already there. */
const putInComposer = (editor: any, body: any[]) => {
    const blocks = sanitizeBlocksForEditor(withoutIds(body), editor);
    if (blocks.length === 0) return false;
    // Asked of the document now, not of the label: typed words are never replaced.
    if (!hasSendableContent(editor.document)) {
        replaceBlocksSafely(editor, blocks, "app draft");
    } else {
        const last = editor.document[editor.document.length - 1];
        editor.insertBlocks(blocks, last, isBlankParagraph(last) ? "before" : "after");
    }
    try {
        editor.setTextCursorPosition(editor.document[editor.document.length - 1], "end");
        editor.focus();
    } catch {
        /* a last block that takes no cursor (a picture, a table) */
    }
    return true;
};

const when = (iso: string, locale: string) => {
    const at = new Date(iso);
    const today = at.toDateString() === new Date().toDateString();
    return new Intl.DateTimeFormat(locale, {
        ...(today ? {} : { month: "short", day: "numeric" }),
        hour: "2-digit",
        minute: "2-digit",
    }).format(at);
};

interface AppDraftStripProps {
    channelId: string;
    /** The thread's first message, above a thread's box. */
    threadRootId?: string;
    editor: any;
    /** Whether the box has something in it now (the button says "Add below"). */
    hasText: boolean;
}

export const AppDraftStrip = ({
    channelId,
    threadRootId,
    editor,
    hasText,
}: AppDraftStripProps) => {
    const { t, locale } = useTranslation();
    const key = appDraftKey(channelId, threadRootId);
    const draft = useAppDraft(key);
    const used = useAppDraftUsed(key);

    useEffect(() => {
        void refreshAppDrafts();
    }, [key]);

    // A used draft comes back when the box is emptied by hand. Asked a moment later: a send
    // empties the box too, and takes the draft first.
    useEffect(
        () =>
            editor.onChange?.(() => {
                queueMicrotask(() => {
                    if (!hasSendableContent(editor.document)) releaseAppDraft(key);
                });
            }),
        [editor, key]
    );

    if (!draft || (used && hasText)) return null;

    const s = t.chat.appDraft;
    const app = APP_NAMES[draft.app] ?? s.otherApp;

    return (
        <Box
            // The floating "Open Genos" button stays clear of these buttons too (MIP-1403).
            data-fab-avoid="composer"
            role="region"
            aria-label={fmt(s.from, { app })}
            sx={{
                mb: 0.75,
                px: 1.25,
                py: 1,
                border: "1px solid",
                borderColor: g.accent.border,
                borderRadius: g.radius.md,
                backgroundColor: g.accent.subtle,
                minWidth: 0,
            }}
        >
            <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                <Box component="span" sx={{ fontWeight: 600, color: g.text.primary }}>
                    {fmt(s.from, { app })}
                </Box>
                {" · "}
                <bdi>{when(draft.updated_at, locale)}</bdi>
            </Typography>
            <Typography
                component="div"
                level="body-sm"
                dir="auto"
                tabIndex={0}
                sx={{
                    color: g.text.primary,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    maxHeight: "min(9em, 20vh)",
                    overflowY: "auto",
                    mt: 0.25,
                }}
            >
                {draftPreview(draft.body)}
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.75 }}>
                <Button
                    size="sm"
                    sx={touchTargetSx("&")}
                    onClick={() => {
                        if (putInComposer(editor, draft.body as any[])) {
                            markAppDraftUsed(key, draft.id);
                        }
                    }}
                >
                    {hasText ? s.addBelow : s.use}
                </Button>
                <Button
                    size="sm"
                    variant="outlined"
                    color="neutral"
                    sx={touchTargetSx("&")}
                    onClick={() => void discardAppDraft(draft)}
                >
                    {s.discard}
                </Button>
            </Box>
        </Box>
    );
};
