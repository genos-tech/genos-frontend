import { useEffect, useState } from "react";
import { Box } from "@mui/joy";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { EmptyState } from "../../../components/ui/feedback/EmptyState";
import { SkeletonLines } from "../../../components/ui/feedback/Skeleton";
import { useAuth } from "../../../context/authState";
import { useTranslation } from "../../../i18n";
import { withDecisions } from "../../../i18n/sections/decisions";
import { g, type } from "../../../theme/tokens";
import { UserProps } from "../../../types/admin";
import { agentMarkdownComponents } from "../../agentQA/agentMarkdownComponents";
import { agentQAUrlTransform } from "../../agentQA/citationUtils";
import { loadSpecificNote } from "../common/services/loadSpecificNote";
import { noteBlocksToMarkdown } from "../common/services/noteMarkdown";
import { DecisionNoteRef } from "./decisionsApi";

/** The note's own words, read when its row is opened: the choices are written there. */
const DecisionNoteText = ({ myself, note }: { myself: UserProps; note: DecisionNoteRef }) => {
    const { t } = useTranslation(withDecisions);
    const { accessToken } = useAuth();
    // `null` while reading; `""` when there is no text to show (an HTML page, a failed read).
    const [text, setText] = useState<string | null>(null);
    const { noteType, noteId } = note;

    useEffect(() => {
        let alive = true;
        void (async () => {
            const fetched = await loadSpecificNote(
                myself,
                noteType === "task" ? 2 : 1,
                noteId,
                accessToken,
                { quiet: true }
            );
            const markdown =
                fetched && !fetched.error && Array.isArray(fetched.body)
                    ? await noteBlocksToMarkdown(fetched.body).catch(() => "")
                    : "";
            if (alive) setText(markdown.trim());
        })();
        return () => {
            alive = false;
        };
        // `myself` is a new object on many renders; the note is what the read is about.
    }, [noteType, noteId, accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

    if (text === null) return <SkeletonLines label={t.common.feedback.loading} />;
    if (!text) return <EmptyState body={t.decisions.noText} size="xs" />;
    return (
        <Box
            // The words may be in another language than the app.
            dir="auto"
            // A list or a table can be wider than a phone: reachable to scroll by keyboard.
            tabIndex={0}
            // Long notes scroll here, so the buttons under the text stay near the row.
            sx={{
                maxHeight: 320,
                overflow: "auto",
                ...type("body-sm"),
                color: g.text.secondary,
                overflowWrap: "anywhere",
                "& h1, & h2, & h3, & h4": { ...type("body-sm"), fontWeight: 600, m: 0, mb: 0.5 },
                "& p": { m: 0, mb: 0.75 },
                "& ul, & ol": { m: 0, mb: 0.75, paddingInlineStart: "20px" },
                // The app's reset takes the markers away; a list of choices needs them.
                "& ul": { listStyle: "disc" },
                "& ol": { listStyle: "decimal" },
                "& li": { mb: 0.25 },
                "& strong": { fontWeight: 600, color: g.text.primary },
                "& table": { borderCollapse: "collapse" },
                "& td, & th": { border: `1px solid ${g.border.subtle}`, px: 0.75 },
                "& img": { maxWidth: "100%" },
            }}
        >
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                urlTransform={agentQAUrlTransform}
                components={{
                    // Often an AI app wrote these words: no picture is fetched, and a link
                    // out says where it goes.
                    ...agentMarkdownComponents,
                    // The page already has its own first and second headings.
                    h1: "h3",
                    h2: "h3",
                }}
            >
                {text}
            </ReactMarkdown>
        </Box>
    );
};

export default DecisionNoteText;
