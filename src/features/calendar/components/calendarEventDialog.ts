import { createElement, type ComponentProps } from "react";

import { DialogLoadFailed } from "../../../components/ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../../../components/ui/modal/ModalLoadingFallback";
import { preloadableLazy } from "../../../utils/preloadableLazy";
import type { CalendarEventModal } from "../../integrations/components/CalendarEventModal";

type Props = ComponentProps<typeof CalendarEventModal>;

const Fallback = (props: Props) =>
    createElement(ModalLoadingFallback, { zIndex: props.zIndex, onClose: props.onClose });

export const CalendarEventDialog = preloadableLazy<Props>(
    () =>
        import("../../integrations/components/CalendarEventModal").then(
            (m) => m.CalendarEventModal
        ),
    Fallback,
    (props) => createElement(DialogLoadFailed, { open: props.open, onClose: props.onClose })
);
