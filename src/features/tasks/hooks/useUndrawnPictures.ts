import { useCallback, useState } from "react";

import { mayFailToDraw } from "../../../utils/drawableImage";

/** The attachments whose picture this browser could not draw (a HEIC outside Safari): their
 *  preview URLs, to show them as file tiles. */
export const useUndrawnPictures = () => {
    const [undrawn, setUndrawn] = useState<ReadonlySet<string>>(() => new Set());
    const onPictureError = useCallback((url: string, name: string) => {
        if (mayFailToDraw(url, name)) setUndrawn((prev) => new Set(prev).add(url));
    }, []);
    return { undrawn, onPictureError };
};
