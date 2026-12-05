import { useEffect, useState } from "react";
import { Box } from "@mui/joy";

import { beginPending } from "../../../services/pending/pendingStore";
import { Spinner } from "../feedback/Skeleton";
import { LOADING_INDICATOR_DELAY_MS } from "../misc/LoadingIndicator";
import { EMOJI_PICKER_RADIUS } from "./emojiPickerRadius";

/**
 * Holds the picker's place, at its size, while its code and emoji data download (MIP-2777).
 * Empty for the first 150 ms.
 */
export const EmojiPickerFallback = () => {
    const [shown, setShown] = useState(false);

    useEffect(() => beginPending(), []);
    useEffect(() => {
        const timer = setTimeout(() => setShown(true), LOADING_INDICATOR_DELAY_MS);
        return () => clearTimeout(timer);
    }, []);

    return (
        <Box
            aria-busy="true"
            data-testid="emoji-picker-fallback"
            sx={{
                width: 352,
                maxWidth: "100vw",
                height: 435,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: "background.popup",
                borderRadius: EMOJI_PICKER_RADIUS,
                visibility: shown ? "visible" : "hidden",
            }}
        >
            <Spinner />
        </Box>
    );
};
