import { Suspense, useEffect, useState, type ComponentProps } from "react";
import { useTheme } from "@mui/joy/styles";

import { DialogLoadFailed } from "../../components/ui/modal/DialogLoadFailed";
import { appWaiting, waitsLikeApp } from "../../features/webPart/waitingState";
import { inWebPart } from "../../features/webPart/webPart";
import { lazyScreen, screenWhenLoaded } from "../../utils/preloadableLazy";
import { ModalLoadingFallback } from "../ui/modal/ModalLoadingFallback";
import type { SettingsModal as SettingsModalComponent } from "./SettingsModal";

// Settings is a 2,200-line modal that pulls the schedules, developer, integrations, memory and
// two-factor sections with it. It used to be imported at module scope by the sidebar, the phone account
// sheet and the Spotlight settings, so every page load downloaded and ran all of it, open or not
// (MIP-2716: a large part of what grew the critical path back over its 760 kB budget). It is fetched
// when it is first opened and then stays mounted, as it did when it was always mounted.
const loadSettingsModal = () => import("./SettingsModal").then((m) => m.SettingsModal);
const SettingsModalImpl = lazyScreen(
    () => loadSettingsModal().then((component) => ({ default: component })),
    DialogLoadFailed
);
// The phone app opens a page that IS the settings: a fallback there holds them back (MIP-3743).
const SettingsPage = screenWhenLoaded(loadSettingsModal, DialogLoadFailed);

export type SettingsModalProps = ComponentProps<typeof SettingsModalComponent>;

export const LazySettingsModal = (props: SettingsModalProps) => {
    // The real dialog's own layer.
    const theme = useTheme();
    const [everOpened, setEverOpened] = useState(props.open);
    useEffect(() => {
        if (props.open) setEverOpened(true);
    }, [props.open]);
    if (!everOpened && !props.open) return null;
    if (inWebPart()) return <SettingsPage {...props} />;
    const Look = props.open && waitsLikeApp() ? appWaiting.Look : undefined;
    return (
        <Suspense
            fallback={
                Look ? (
                    <Look />
                ) : props.open ? (
                    <ModalLoadingFallback
                        height={760}
                        size="xl"
                        zIndex={theme.zIndex.modal}
                        clearBottomBar
                        onClose={props.onClose}
                    />
                ) : null
            }
        >
            <SettingsModalImpl {...props} />
        </Suspense>
    );
};
