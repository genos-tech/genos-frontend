import { Suspense, useEffect, useState, type ComponentProps } from "react";
import { useTheme } from "@mui/joy/styles";

import { DialogLoadFailed } from "../../../../components/ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../../../../components/ui/modal/ModalLoadingFallback";
import { lazyScreen } from "../../../../utils/preloadableLazy";
import type { ModalImportMarkdown } from "./ModalImportMarkdown";

// The import dialog is opened on demand. Every caller must come through here: one static import of
// `ModalImportMarkdown` puts its chunk back into the chat, notes and task screens (MIP-2816).
const Impl = lazyScreen(
    () => import("./ModalImportMarkdown").then((m) => ({ default: m.ModalImportMarkdown })),
    DialogLoadFailed
);

export const LazyModalImportMarkdown = (props: ComponentProps<typeof ModalImportMarkdown>) => {
    const theme = useTheme();
    // Fetched at the first open, then it stays mounted.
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
                        size="md"
                        // The real dialog's own layer.
                        zIndex={
                            props.hostZIndex != null ? props.hostZIndex + 1 : theme.zIndex.modal
                        }
                        onClose={props.onClose}
                    />
                ) : null
            }
        >
            <Impl {...props} />
        </Suspense>
    );
};
