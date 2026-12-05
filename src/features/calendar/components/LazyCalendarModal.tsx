import { lazy, Suspense, useEffect, useState, type ComponentProps } from "react";

import { ModalLoadingFallback } from "../../../components/ui/modal/ModalLoadingFallback";
import type { CalendarModal as CalendarModalComponent } from "./CalendarModal";

// The calendar (month, timeline and event views, about 140 kB of source) is opened on demand, but
// App imported it at module scope, so every page load carried it (MIP-2716). Fetched when it is first
// opened, then it stays mounted.
const CalendarModalImpl = lazy(() =>
    import("./CalendarModal").then((m) => ({ default: m.CalendarModal }))
);

export const LazyCalendarModal = (props: ComponentProps<typeof CalendarModalComponent>) => {
    const [everOpened, setEverOpened] = useState(props.open);
    useEffect(() => {
        if (props.open) setEverOpened(true);
    }, [props.open]);
    if (!everOpened && !props.open) return null;
    return (
        <Suspense
            fallback={
                props.open ? (
                    <ModalLoadingFallback size="app" fullScreenOnMobile onClose={props.onClose} />
                ) : null
            }
        >
            <CalendarModalImpl {...props} />
        </Suspense>
    );
};
