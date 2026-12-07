import { createElement, type ComponentProps } from "react";
import { useTheme } from "@mui/joy/styles";

import { preloadableLazy } from "../../utils/preloadableLazy";
import { DialogLoadFailed } from "../ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../ui/modal/ModalLoadingFallback";
import type { HistoryModal } from "./HistoryModal";

type Props = ComponentProps<typeof HistoryModal>;

const Fallback = (props: Props) => {
    const theme = useTheme();
    return props.open
        ? createElement(ModalLoadingFallback, {
              size: "lg",
              zIndex: theme.zIndex.modal,
              onClose: props.onClose,
          })
        : null;
};

export const HistoryDialog = preloadableLazy<Props>(
    () => import("./HistoryModal").then((m) => m.HistoryModal),
    Fallback,
    (props) => createElement(DialogLoadFailed, { open: props.open, onClose: props.onClose })
);
