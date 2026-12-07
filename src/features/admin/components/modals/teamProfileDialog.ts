import { createElement, type ComponentProps } from "react";

import { DialogLoadFailed } from "../../../../components/ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../../../../components/ui/modal/ModalLoadingFallback";
import { PROFILE_MODAL_Z_INDEX } from "../../../../components/ui/styles/commonStyle";
import { preloadableLazy } from "../../../../utils/preloadableLazy";
import type { ModalTeamProfile } from "./ModalTeamProfile";

type Props = ComponentProps<typeof ModalTeamProfile>;

const Fallback = (props: Props) =>
    props.openModalTeamProfile
        ? createElement(ModalLoadingFallback, {
              size: "profile",
              zIndex: PROFILE_MODAL_Z_INDEX,
              fullScreenOnMobile: true,
              onClose: () => props.setOpenModalTeamProfile(false),
          })
        : null;

/** The team profile, with the Slack import, sample data and connected teams panels it holds. */
export const TeamProfileDialog = preloadableLazy<Props>(
    () => import("./ModalTeamProfile").then((m) => m.ModalTeamProfile),
    Fallback,
    (props) =>
        createElement(DialogLoadFailed, {
            open: props.openModalTeamProfile,
            onClose: () => props.setOpenModalTeamProfile(false),
        })
);
