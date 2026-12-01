import { lazy, Suspense, useEffect, useState, type ComponentProps } from "react";

import type { SpotlightSettingsModal as SpotlightSettingsModalComponent } from "./SpotlightSettingsModal";

// Its sections come from the Settings modal, which is large (see `LazySettingsModal`): fetched when it
// is first opened, then it stays mounted (MIP-2716).
const SpotlightSettingsModalImpl = lazy(() =>
    import("./SpotlightSettingsModal").then((m) => ({ default: m.SpotlightSettingsModal }))
);

export const LazySpotlightSettingsModal = (
    props: ComponentProps<typeof SpotlightSettingsModalComponent>
) => {
    const [everOpened, setEverOpened] = useState(props.open);
    useEffect(() => {
        if (props.open) setEverOpened(true);
    }, [props.open]);
    if (!everOpened && !props.open) return null;
    return (
        <Suspense fallback={null}>
            <SpotlightSettingsModalImpl {...props} />
        </Suspense>
    );
};
