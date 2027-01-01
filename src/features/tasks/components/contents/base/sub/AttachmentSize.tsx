import { Typography } from "@mui/joy";

import { g } from "../../../../../../theme/tokens";
import { useFileSize } from "../../../../../../utils/fileSize";
import { formatSize } from "../../../../../channel/components/messageAttachmentsHelpers";

/** The size under an attachment's name: of the file at hand, else asked for. */
export const AttachmentSize = ({ url, file }: { url: string; file: unknown }) => {
    const bytes = useFileSize(url, file instanceof File ? file.size : undefined);
    return bytes == null ? null : (
        <Typography dir="ltr" level="body-xs" sx={{ color: g.text.secondary }}>
            {formatSize(bytes)}
        </Typography>
    );
};
