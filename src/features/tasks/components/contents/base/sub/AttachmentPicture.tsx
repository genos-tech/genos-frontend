import { useProtectedMediaSrc } from "../../../../../../hooks/common/useProtectedMediaSrc";

/** The picture of a task's attachment. A saved one is private: an `<img>` cannot send the session,
 *  so it is loaded with it first (`utils/mediaAuth`). One still uploading is shown as it is. */
export const AttachmentPicture = ({ url, onError }: { url: string; onError?: () => void }) => {
    const src = useProtectedMediaSrc(url);
    return src ? (
        <img
            alt=""
            src={src}
            style={{
                maxWidth: 300,
                maxHeight: 300,
                width: "auto",
                height: "auto",
                display: "block",
            }}
            onError={onError}
        />
    ) : null;
};
