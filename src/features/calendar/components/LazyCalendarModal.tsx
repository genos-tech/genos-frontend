import { Suspense, useEffect, useState, type ComponentProps } from "react";
import { useTheme } from "@mui/joy/styles";

import { DialogLoadFailed } from "../../../components/ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../../../components/ui/modal/ModalLoadingFallback";
import { lazyScreen } from "../../../utils/preloadableLazy";
import type { CalendarModal as CalendarModalComponent } from "./CalendarModal";

// The calendar (month, timeline and event views, about 140 kB of source) is opened on demand, but
// App imported it at module scope, so every page load carried it (MIP-2716). Fetched when it is first
// opened, then it stays mounted.
const CalendarModalImpl = lazyScreen(
    () => import("./CalendarModal").then((m) => ({ default: m.CalendarModal })),
    DialogLoadFailed
);

export const LazyCalendarModal = (props: ComponentProps<typeof CalendarModalComponent>) => {
    // The real dialog's own layer.
    const theme = useTheme();
    const [everOpened, setEverOpened] = useState(props.open);
    useEffect(() => {
        if (props.open) setEverOpened(true);
    }, [props.open]);
    if (!everOpened && !props.open) return null;
    return (
        <Suspense
            fallback={
                props.open ? (
                    <ModalLoadingFallback
                        // The connected month view's height, so it does not grow into it.
                        height={671}
                        size="app"
                        zIndex={theme.zIndex.modal}
                        fullScreenOnMobile
                        onClose={props.onClose}
                    />
                ) : null
            }
        >
            <CalendarModalImpl {...props} />
        </Suspense>
    );
};
