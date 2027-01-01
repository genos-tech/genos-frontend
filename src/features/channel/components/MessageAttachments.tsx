/**
 * `MessageAttachments` — display strip for `Message.attachments`.
 *
 * Renders one chip per attachment with the filename + size + a
 * download link (the `fileUrl` field is generated server-side by DRF's
 * FileField). Image-mime attachments additionally render an inline
 * preview thumbnail above the chip so users see the picture without
 * clicking through.
 *
 * Both the thumbnail and the download go through the authenticated media
 * path (`utils/mediaAuth`) rather than letting the browser authenticate
 * them with its cookie — see that module for why the cookie is not
 * trustworthy here.
 *
 * Read-only on the v3 surfaces for now: there is no v3 upload endpoint
 * yet (legacy uploads still go to `/api/v2/chat/attachment/`). This
 * surface displays whatever the backend serializer returns, so once a
 * v3 upload route + attachment backfill ship, the same component picks
 * them up without changes.
 */

import { useState, type CSSProperties } from "react";
import { CircularProgress } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useProtectedMediaSrc } from "../../../hooks/common/useProtectedMediaSrc";
import { useInFlight } from "../../../services/pending/inFlightStore";
import { g, rem } from "../../../theme/tokens";
import type { MessageAttachment } from "../../../types/channel";
import { downloadFile } from "../../../utils/downloadUtils";
import { isPictureType, isUndrawableImage, mayFailToDraw } from "../../../utils/drawableImage";
import { AttachmentActionsMenu } from "../../notes/common/components/AttachmentActionsMenu";
import { isImportableTextFile } from "../../notes/common/services/importableAttachment";
import { formatSize } from "./messageAttachmentsHelpers";

/** The bits of an attachment the "Import as note" flow needs. */
export type ImportableAttachment = { url: string; name: string };

interface MessageAttachmentsProps {
    messageId: string;
    attachments: readonly MessageAttachment[];
    /** When set, `.md` / `.markdown` / `.txt` attachments get a menu with
     *  "Import as note" next to the chip. Omitted (e.g. a surface with no
     *  notes wiring) = no menu, behaviour unchanged. */
    onImportAsNote?: (attachment: ImportableAttachment) => void;
}

const STRIP_STYLE: CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
};

const CHIP_STYLE: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "4px 8px",
    background: g.hover,
    border: `1px solid ${g.border.default}`,
    borderRadius: g.radius.sm,
    fontSize: rem(12),
    color: g.text.primary,
    textDecoration: "none",
    maxWidth: 280,
};

const PREVIEW_STYLE: CSSProperties = {
    display: "block",
    maxWidth: 240,
    maxHeight: 180,
    borderRadius: g.radius.sm,
    border: `1px solid ${g.border.default}`,
    marginBottom: 4,
};

export function MessageAttachments({
    messageId,
    attachments,
    onImportAsNote,
}: MessageAttachmentsProps) {
    if (!attachments || attachments.length === 0) return null;
    return (
        <div data-testid={`message-attachments-${messageId}`} style={STRIP_STYLE}>
            {attachments.map((a) => (
                <AttachmentChip
                    key={a.id}
                    attachment={a}
                    messageId={messageId}
                    onImportAsNote={onImportAsNote}
                />
            ))}
        </div>
    );
}

interface AttachmentChipProps {
    messageId: string;
    attachment: MessageAttachment;
    onImportAsNote?: (attachment: ImportableAttachment) => void;
}

function AttachmentChip({ messageId, attachment, onImportAsNote }: AttachmentChipProps) {
    const filename = attachment.fileName || extractFilename(attachment.fileUrl);
    // A picture only of a type a browser draws; a HEIC this one cannot draw is found on load.
    const [failedUrl, setFailedUrl] = useState<string>();
    const isImage =
        isPictureType(attachment.mime) &&
        !isUndrawableImage(attachment.fileUrl, filename) &&
        failedUrl !== attachment.fileUrl;
    const sizeLabel = formatSize(attachment.sizeBytes);
    const downloading = useInFlight(`download:${attachment.fileUrl}`);
    // `/media/` attachments are gated per file, and an <img> can only offer
    // the browser's cookie — which has proven to be the wrong user's, or
    // blocked outright. Resolve to a blob fetched as the signed-in session.
    const previewSrc = useProtectedMediaSrc(isImage ? attachment.fileUrl : undefined);
    return (
        <div data-testid={`message-attachment-${messageId}-${attachment.id}`}>
            {isImage && previewSrc && (
                <img
                    alt={filename}
                    data-testid={`message-attachment-preview-${attachment.id}`}
                    loading="lazy"
                    src={previewSrc}
                    style={PREVIEW_STYLE}
                    onError={() => {
                        if (mayFailToDraw(attachment.fileUrl, filename)) {
                            setFailedUrl(attachment.fileUrl);
                        }
                    }}
                />
            )}
            <div
                style={{ display: "inline-flex", alignItems: "center", gap: 2, maxWidth: "100%" }}
            >
                <AppTooltip title={`${filename} — ${sizeLabel}`}>
                    <a
                        aria-busy={downloading}
                        data-testid={`message-attachment-link-${attachment.id}`}
                        download={filename}
                        href={attachment.fileUrl}
                        rel="noreferrer"
                        style={CHIP_STYLE}
                        target="_blank"
                        onClick={(e) => {
                            // Same credential problem, one step worse: a plain
                            // navigation would replace the tab with the API's
                            // JSON error. `downloadFile` carries the session
                            // token. `href` stays for copy-link / middle-click.
                            e.preventDefault();
                            void downloadFile(attachment.fileUrl, filename);
                        }}
                    >
                        <span aria-hidden="true">
                            {downloading ? (
                                <CircularProgress
                                    size="sm"
                                    sx={{ "--CircularProgress-size": "14px" }}
                                />
                            ) : isImage ? (
                                "🖼️"
                            ) : (
                                "📎"
                            )}
                        </span>
                        <span
                            style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                            }}
                        >
                            {/* An island: in an RTL row the ellipsis would eat the START
                                of a Latin file name (App.css, g-bidi-island). */}
                            <bdi className="g-bidi-island">{filename}</bdi>
                        </span>
                        {/* "2 KB" is a number and a unit: in RTL it read "KB 2". */}
                        <span dir="ltr" style={{ opacity: 0.6, flexShrink: 0 }}>
                            {sizeLabel}
                        </span>
                    </a>
                </AppTooltip>
                {onImportAsNote && isImportableTextFile(filename) && (
                    <AttachmentActionsMenu
                        name={filename}
                        onDownload={() => void downloadFile(attachment.fileUrl, filename)}
                        onImportAsNote={() =>
                            onImportAsNote({ url: attachment.fileUrl, name: filename })
                        }
                    />
                )}
            </div>
        </div>
    );
}

/** Pull the filename off a URL or path. Strips query string, fragment,
 *  and any leading directories. */
function extractFilename(fileUrl: string): string {
    if (!fileUrl) return "attachment";
    try {
        const u = new URL(fileUrl, "http://placeholder.invalid");
        const last = u.pathname.split("/").filter(Boolean).pop();
        if (last) return decodeURIComponent(last);
    } catch {
        /* fall through */
    }
    const stripped = fileUrl.split(/[?#]/)[0];
    const last = stripped.split("/").filter(Boolean).pop();
    return last ? decodeURIComponent(last) : "attachment";
}
