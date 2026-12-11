import { Suspense, useEffect, useState, type ComponentProps } from "react";

import { DialogLoadFailed } from "../../components/ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../../components/ui/modal/ModalLoadingFallback";
import { lazyScreen } from "../../utils/preloadableLazy";
import type { SpotlightSettingsModal as SpotlightSettingsModalComponent } from "./SpotlightSettingsModal";

// Its sections come from the Settings modal, which is large (see `LazySettingsModal`): fetched when it
// is first opened, then it stays mounted (MIP-2716).
const SpotlightSettingsModalImpl = lazyScreen(
    () => import("./SpotlightSettingsModal").then((m) => ({ default: m.SpotlightSettingsModal })),
    DialogLoadFailed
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
        <Suspense
            fallback={
                props.open ? (
                    <ModalLoadingFallback
                        // The real dialog's content overflows, so it stands as tall as the window
                        // allows; ModalFrame caps this to that.
                        height={2000}
                        size="md"
                        // The layer of the dialog it stands in for.
                        zIndex={13200}
                        onClose={props.onClose}
                    />
                ) : null
            }
        >
            <SpotlightSettingsModalImpl {...props} />
        </Suspense>
    );
};
