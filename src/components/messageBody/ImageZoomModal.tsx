/**
 * Click-to-zoom lightbox for an image in a message, note or task body.
 *
 * One component for every surface that zooms an image (the chat bubble editor,
 * the plain-DOM `LightMessageBody`, the note and task editors, the task tabs and
 * the attachment strip of the create form). Each of them used to inline its own
 * copy of the dialog, in a hand-built frame; they now share the `ModalFrame`
 * (MIP-1126): a title row with the download action and the X, and the image in a
 * dialog as wide as the image.
 */

import DownloadIcon from "@mui/icons-material/Download";
import { IconButton } from "@mui/joy";

import { inWebPart, sourceOf } from "../../features/webPart/webPart";
import { useBusyAction } from "../../hooks/common/useBusyAction";
import { useProtectedMediaSrc } from "../../hooks/common/useProtectedMediaSrc";
import { useTranslation } from "../../i18n";
import { focusRing, g } from "../../theme/tokens";
import { getLocalCurrentTimestamp } from "../../utils/dateUtils";
import { downloadPicture } from "../../utils/downloadUtils";
import { useNoteModalHostZIndex } from "../modals/noteModalHostZIndex";
import { AppTooltip } from "../ui/AppTooltip";
import { ModalFrame } from "../ui/modal/ModalFrame";

export type ImageZoomModalProps = {
    /** What to show, or `null` when closed. A protected `/media/` address is loaded with the
     *  session, like the picture that was clicked. */
    src: string | null;
    onClose: () => void;
    /** Start of the downloaded file's name (`<stem>-<timestamp>.<extension>`). */
    filenameStem?: string;
    /** Replaces the default download (fetch the src, save it under `filenameStem`). */
    onDownload?: (src: string) => void | Promise<void>;
    /** Exact layer; the frame's page layer (10010) when omitted. */
    zIndex?: number;
    /** The layer of the surface that opened the lightbox; the frame sits above it. Read
     *  from `UrlLinkModal`'s context when the lightbox is opened inside a modal-hosted
     *  preview (MIP-1193), so a picture zoomed there is not behind it. */
    hostZIndex?: number;
};

export const ImageZoomModal = ({
    src,
    onClose,
    filenameStem = "chat-message-image",
    onDownload,
    zIndex,
    hostZIndex,
}: ImageZoomModalProps) => {
    const { t } = useTranslation();
    const contextHost = useNoteModalHostZIndex();
    // A picture clicked in an editor hands over the address it is shown from (MIP-3744).
    const source = src === null ? null : sourceOf(src);
    const shown = useProtectedMediaSrc(source);
    const saving = useBusyAction();

    const handleDownload = async (url: string) => {
        if (onDownload) {
            await onDownload(url);
            return;
        }
        await downloadPicture(url, `${filenameStem}-${getLocalCurrentTimestamp()}`);
    };

    return (
        <ModalFrame
            hostZIndex={hostZIndex ?? contextHost}
            open={source !== null}
            size="fit"
            title={t.common.editor.imagePreviewTitle}
            zIndex={zIndex}
            headerAccessory={
                // A download of its own saves a file that is only here: the phone app cannot (MIP-3500).
                source && !(onDownload && inWebPart()) ? (
                    <AppTooltip placement="bottom" size="sm" title={t.common.editor.download}>
                        <IconButton
                            aria-label={t.common.editor.download}
                            color="neutral"
                            size="sm"
                            variant="plain"
                            sx={{
                                mt: "-4px",
                                color: g.text.secondary,
                                "&:hover": { background: g.hover, color: g.text.primary },
                                "&:focus:not(:focus-visible)": { outline: "none" },
                                "&:focus-visible": focusRing,
                            }}
                            loading={saving.busy}
                            onClick={() => void saving.run(() => handleDownload(source))}
                        >
                            <DownloadIcon />
                        </IconButton>
                    </AppTooltip>
                ) : null
            }
            flush
            headerDivider
            onClose={onClose}
        >
            {source && shown ? (
                <img
                    alt={t.common.editor.imagePreviewAlt}
                    src={shown}
                    style={{
                        display: "block",
                        maxWidth: "calc(100vw - 26px)",
                        maxHeight: "calc(100dvh - 130px)",
                        margin: "0 auto",
                    }}
                />
            ) : null}
        </ModalFrame>
    );
};
