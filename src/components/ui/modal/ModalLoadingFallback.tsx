import { useEffect, useLayoutEffect, useState } from "react";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { beginPending } from "../../../services/pending/pendingStore";
import { Spinner } from "../feedback/Skeleton";
import { LOADING_INDICATOR_DELAY_MS } from "../misc/LoadingIndicator";
import { addStandIn } from "./dialogStandIns";
import {
    MODAL_FRAME_DEFAULT_Z_INDEX,
    MODAL_FRAME_HOST_OFFSET,
    ModalFrame,
    type ModalFrameProps,
} from "./ModalFrame";

type ModalLoadingFallbackProps = Pick<
    ModalFrameProps,
    | "onClose"
    | "size"
    | "zIndex"
    | "hostZIndex"
    | "fullScreenOnMobile"
    | "clearBottomBar"
    | "height"
>;

/**
 * The frame of a dialog that is not here yet: its data is being fetched, or its code is
 * downloading (MIP-2765). Pass the real dialog's size and layer, so it is replaced in place.
 * Nothing shows for the first 150 ms, so a fast open does not flash.
 */
export const ModalLoadingFallback = (props: ModalLoadingFallbackProps) => {
    const { t } = useTranslation();
    const [shown, setShown] = useState(false);

    // The top bar too, for as long as this stands in.
    useEffect(() => beginPending(), []);

    useEffect(() => {
        const timer = setTimeout(() => setShown(true), LOADING_INDICATOR_DELAY_MS);
        return () => clearTimeout(timer);
    }, []);

    const layer =
        props.hostZIndex != null
            ? props.hostZIndex + MODAL_FRAME_HOST_OFFSET
            : (props.zIndex ?? MODAL_FRAME_DEFAULT_Z_INDEX);
    useLayoutEffect(() => (shown ? addStandIn(layer) : undefined), [shown, layer]);

    if (!shown) return null;

    return (
        <ModalFrame {...props} title={t.common.feedback.loading} open>
            <Box aria-busy="true" sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                <Spinner size="lg" />
            </Box>
        </ModalFrame>
    );
};
