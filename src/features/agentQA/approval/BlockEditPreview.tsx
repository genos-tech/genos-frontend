// Approval card for `edit_note_block` (MIP-3275): ONE block of a note changes, so the card shows
// the block as it is now beside the words that replace it. Red marks what goes, green what comes;
// each side also has a sign and a one-word label, so the colours are never the only signal. The
// old text comes from the server (`block_old_text`, only for a note the member may read); without
// it (an older backend, an unreadable block) the card shows the new words alone. Both sides are
// plain text, so a markdown mark in the proposal is visible as sent.

import type { ReactNode } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import StickyNote2RoundedIcon from "@mui/icons-material/StickyNote2Rounded";
import { Box, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import type { ApprovalPreviewProps } from "./approvalRenderers";

const asString = (v: unknown): string | undefined =>
    typeof v === "string" || typeof v === "number" ? String(v) : undefined;

const Side = ({
    tone,
    label,
    icon,
    children,
}: {
    tone: "danger" | "success";
    label: string;
    icon: ReactNode;
    children: ReactNode;
}) => (
    <Box
        role="group"
        aria-label={label}
        sx={{
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 0.25,
            p: 1,
            borderRadius: g.radius.sm,
            border: "1px solid",
            borderColor: g[tone].border,
            background: g[tone].subtle,
        }}
    >
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: g[tone].text }}>
            {icon}
            <Typography level="body-xs" sx={{ color: "inherit", fontWeight: 600 }}>
                {label}
            </Typography>
        </Box>
        <Typography
            level="body-sm"
            sx={{
                color: g.text.primary,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                maxHeight: 200,
                overflowY: "auto",
            }}
        >
            {children}
        </Typography>
    </Box>
);

export const BlockEditPreview = ({ args }: ApprovalPreviewProps) => {
    const { t } = useTranslation();
    const op = asString(args.op);
    const note = asString(args.note_title) || `#${asString(args.note_id)}`;
    const before = asString(args.block_old_text);
    const after = asString(args.content_text);
    const showBefore = op !== "insert_after" && before !== undefined;
    const showAfter = op !== "delete" && after !== undefined;

    const header =
        op === "insert_after"
            ? t.agentApproval.addNoteBlock
            : op === "delete"
              ? t.agentApproval.removeNoteBlock
              : t.agentApproval.editNoteBlock;

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, mb: 0.75 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                <StickyNote2RoundedIcon sx={{ fontSize: 16, color: g.warning.text }} />
                <Typography level="body-sm" sx={{ fontWeight: 600, color: g.text.primary }}>
                    {fmt(header, { note })}
                </Typography>
            </Box>
            <Box
                sx={{
                    display: "grid",
                    gap: 0.75,
                    gridTemplateColumns: {
                        xs: "minmax(0, 1fr)",
                        sm:
                            showBefore && showAfter
                                ? "repeat(2, minmax(0, 1fr))"
                                : "minmax(0, 1fr)",
                    },
                }}
            >
                {showBefore ? (
                    <Side
                        tone="danger"
                        label={t.agentApproval.blockBefore}
                        icon={<RemoveRoundedIcon sx={{ fontSize: 16 }} />}
                    >
                        {before || "—"}
                    </Side>
                ) : null}
                {showAfter ? (
                    <Side
                        tone="success"
                        label={t.agentApproval.blockAfter}
                        icon={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                    >
                        {after}
                    </Side>
                ) : null}
            </Box>
        </Box>
    );
};
