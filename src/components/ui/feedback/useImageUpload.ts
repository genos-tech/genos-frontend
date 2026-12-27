import { useRef, useState, type ChangeEvent } from "react";

import { useTranslation } from "../../../i18n";
import { trackPending } from "../../../services/pending/pendingStore";
import { isNoRoom } from "../../../services/uploadRoom";
import { toast } from "./toastStore";

/**
 * Runs a profile-image upload from a file input (MIP-2778): `uploading` while it is under way,
 * a toast if it fails (the old image stays), and the input cleared so the same file can be
 * picked again.
 */
export const useImageUpload = (
    upload: (event: ChangeEvent<HTMLInputElement>) => Promise<void>
) => {
    const { t } = useTranslation();
    const [uploading, setUploading] = useState(false);
    const busyRef = useRef(false);

    const onFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        if (busyRef.current || !event.target.files?.length) return;
        busyRef.current = true;
        setUploading(true);
        const input = event.target;
        try {
            await trackPending(upload(event));
        } catch (error) {
            console.warn("Image upload failed:", error);
            // "Try again" would be wrong for a file there is no room for: that one says why.
            toast.error(
                isNoRoom(error) ? (error as Error).message : t.common.feedback.imageUploadFailed
            );
        } finally {
            input.value = "";
            busyRef.current = false;
            setUploading(false);
        }
    };

    return { uploading, onFileChange };
};
