import { memo } from "react";
import AttachFileRoundedIcon from "@mui/icons-material/AttachFileRounded";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import { Box, Link } from "@mui/joy";

import { useResolvedUserName } from "../../../components/ui/avatars/AvatarContext";
import { fmt, useTranslation } from "../../../i18n";
import { withHuddle } from "../../../i18n/sections/huddle";
import { focusRing, g, type } from "../../../theme/tokens";
import type { Message } from "../../../types/channel";
import { entityRefToHref } from "../../../utils/entityHref";
import type { HuddleApp } from "../huddleApp";
import { linesOf } from "./plainBody";

type Props = { message: Message; folded: boolean; projectId: number | null; app: HuddleApp };

/** One message: who, and what they wrote. A project chat's task card opens its task. */
export const ChatRow = memo(({ message, folded, projectId, app }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const name = useResolvedUserName(
        message.sender?.userId,
        message.sender?.userName || words.people.someone
    );
    const meta = message.metadata ?? {};
    const taskId = message.taskId ?? (typeof meta.taskId === "number" ? meta.taskId : null);
    const code = message.displayId ?? (typeof meta.displayId === "string" ? meta.displayId : "");
    const lines = folded ? [] : linesOf(message.body, message.bodyText);
    return (
        <Box
            component="li"
            data-row={message.id}
            sx={{
                ...type("body-sm"),
                px: 1.25,
                py: 0.75,
                borderRadius: g.radius.sm,
                background: g.surface.default,
                color: g.text.primary,
                overflowWrap: "anywhere",
            }}
        >
            {folded ? (
                <Box sx={{ color: g.text.secondary }}>{words.chat.blocked}</Box>
            ) : (
                <>
                    {!message.sender?.isSystemUser && (
                        // The gap is the row's: the name's own direction must not move it.
                        <Box component="span" sx={{ fontWeight: 600, marginInlineEnd: "6px" }}>
                            <bdi>{name}</bdi>
                        </Box>
                    )}
                    {lines.map((line, i) => (
                        <Box
                            key={i}
                            component={i === 0 ? "span" : "div"}
                            dir="auto"
                            sx={{ whiteSpace: "pre-wrap", minHeight: "1lh" }}
                        >
                            {line.map((piece, j) =>
                                piece.href ? (
                                    <Link
                                        key={j}
                                        href={piece.href}
                                        rel="noopener noreferrer"
                                        target="_blank"
                                    >
                                        {piece.text}
                                    </Link>
                                ) : piece.mention ? (
                                    <Box key={j} component="span" sx={{ color: g.accent.text }}>
                                        {piece.text}
                                    </Box>
                                ) : (
                                    piece.text
                                )
                            )}
                        </Box>
                    ))}
                    {message.attachments.length > 0 && (
                        <Box sx={{ display: "flex", gap: 0.5, color: g.text.secondary }}>
                            <AttachFileRoundedIcon sx={{ fontSize: 16, mt: "1px" }} />
                            <bdi>
                                {message.attachments
                                    .map((file) => file.fileName)
                                    .filter(Boolean)
                                    .join(", ") ||
                                    fmt(words.chat.files, { count: message.attachments.length })}
                            </bdi>
                        </Box>
                    )}
                    {taskId !== null && projectId !== null && (
                        <Box
                            component="button"
                            type="button"
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.5,
                                mt: 0.5,
                                p: 0,
                                border: 0,
                                background: "none",
                                cursor: "pointer",
                                font: "inherit",
                                color: g.accent.text,
                                "@media (pointer: coarse)": { minHeight: 44 },
                                "&:focus-visible": focusRing,
                            }}
                            onClick={() =>
                                app.open(
                                    entityRefToHref({
                                        entityType: "task",
                                        projectId: String(projectId),
                                        taskId: String(taskId),
                                    })
                                )
                            }
                        >
                            <CheckBoxOutlinedIcon sx={{ fontSize: 16 }} />
                            {fmt(words.together.openNamed, { title: code || words.together.task })}
                        </Box>
                    )}
                </>
            )}
        </Box>
    );
});
ChatRow.displayName = "ChatRow";
