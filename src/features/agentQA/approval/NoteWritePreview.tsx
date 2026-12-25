// Structured preview for `create_note` / `update_note` proposals: one
// header line saying what happens to which note (destination chips for
// creates, changed-field chips for updates) above the proposed body
// rendered as markdown — the body IS the proposal, so it's shown in
// full inside a scroll box rather than behind a toggle. Renders purely
// from the (friendly-ized) proposal arguments: project_id arrives as
// the project name, task_id as the task's display id, folder_id as the
// folder name, and updates carry a server-resolved `note_title`; a chat
// note's create carries a server-resolved `chat_name`.

import StickyNote2RoundedIcon from "@mui/icons-material/StickyNote2Rounded";
import { Box, Typography } from "@mui/joy";
import ReactMarkdown from "react-markdown";

import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import { ExternalLink } from "../agentMarkdown";
import { agentMarkdownComponents } from "../agentMarkdownComponents";
import type { ApprovalPreviewProps } from "./approvalRenderers";
import { MetaChip } from "./previewHelpers";
import { placeValue } from "./previewValues";

const asString = (v: unknown): string | undefined =>
    typeof v === "string" || typeof v === "number" ? String(v) : undefined;

export const NoteWritePreview = ({ args }: ApprovalPreviewProps) => {
    const { t } = useTranslation();

    // `note_id` only exists on update_note proposals (create_note's
    // result has one, but its ARGS never do) — that's the mode switch.
    const isUpdate = args.note_id !== undefined && args.note_id !== null;
    const noteType = asString(args.note_type);
    const title = asString(args.title);
    const body = asString(args.content_text);
    const projectLabel = asString(args.project_id);
    const taskLabel = asString(args.task_id);
    const folderLabel = asString(args.folder_id);
    const chatLabel = asString(args.chat_name) || asString(args.chat_id);
    const isThread = Boolean(asString(args.thread_id)) || /\/thread\//.test(chatLabel ?? "");

    const newNoteHeader: Record<string, string> = {
        task: t.agentApproval.newTaskNote,
        team: t.agentApproval.newTeamNote,
        chat: t.agentApproval.newChatNote,
    };
    const header = isUpdate
        ? fmt(t.agentApproval.updateNote, {
              note: asString(args.note_title) || `#${asString(args.note_id)}`,
          })
        : newNoteHeader[noteType ?? ""] || t.agentApproval.newPersonalNote;

    // Creates show WHERE the note lands; updates show WHAT changes.
    const chips: string[] = [];
    if (isUpdate) {
        if (title) chips.push(t.agentApproval.changesTitle);
        if (args.content_text !== undefined && args.content_text !== null) {
            chips.push(t.agentApproval.changesBody);
        }
        // A team folder can be read by the team, so the card says which one.
        if ("folder_id" in args)
            chips.push(
                `${t.agentApproval.changesFolder}: ${placeValue(args.folder_id, t.agentApproval.cleared)}`
            );
    } else {
        if (projectLabel) chips.push(`${t.agentApproval.project}: ${projectLabel}`);
        if (taskLabel) chips.push(`${t.agentApproval.task}: ${taskLabel}`);
        if (folderLabel) chips.push(`${t.agentApproval.folder}: ${folderLabel}`);
        if (noteType === "chat" && chatLabel) {
            chips.push(`${t.agentApproval.chat}: ${chatLabel}`);
            if (isThread) chips.push(t.agentApproval.thread);
        }
    }

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, mb: 0.75 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                <StickyNote2RoundedIcon sx={{ fontSize: 16, color: g.warning.text }} />
                <Typography level="body-sm" sx={{ fontWeight: 700, color: g.text.primary }}>
                    {header}
                </Typography>
                {chips.map((c) => (
                    <MetaChip key={c} label={c} />
                ))}
            </Box>

            {title ? (
                <Typography level="body-sm" sx={{ fontWeight: 600, color: g.text.primary }}>
                    {title}
                </Typography>
            ) : null}

            {body ? (
                <Box
                    sx={{
                        maxHeight: 260,
                        overflowY: "auto",
                        pl: 1.25,
                        borderLeft: "2px solid",
                        borderColor: g.border.subtle,
                        fontSize: "0.8125rem",
                        color: g.text.secondary,
                        "& p": { m: 0 },
                        "& ul, & ol": { m: 0, pl: 2.5 },
                        "& h1, & h2, & h3": {
                            m: 0,
                            mt: 0.5,
                            fontSize: "0.875rem",
                            color: g.text.primary,
                        },
                    }}
                >
                    <ReactMarkdown
                        components={{
                            // Shown as a chip naming its host, never
                            // fetched: what is being approved should be
                            // visible without the preview phoning out.
                            img: agentMarkdownComponents.img,
                            // Proposed bodies may carry citation-token links
                            // ([prose](task:12)) that only become real
                            // /workspace/... hrefs when the backend converts
                            // the body at save time. Rendering them as
                            // anchors here would navigate the SPA to a bogus
                            // relative URL on click — show them as
                            // underlined text instead; real web links open
                            // in a new tab as usual.
                            a: ({ href, children }) =>
                                href && /^(https?:|mailto:)/.test(href) ? (
                                    <ExternalLink href={href}>{children}</ExternalLink>
                                ) : (
                                    <Box component="span" sx={{ textDecoration: "underline" }}>
                                        {children}
                                    </Box>
                                ),
                        }}
                    >
                        {body}
                    </ReactMarkdown>
                </Box>
            ) : null}
        </Box>
    );
};
