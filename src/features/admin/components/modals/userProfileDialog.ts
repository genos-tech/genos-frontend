import { createElement, useState, type ComponentProps } from "react";

import { DialogLoadFailed } from "../../../../components/ui/modal/DialogLoadFailed";
import { ModalLoadingFallback } from "../../../../components/ui/modal/ModalLoadingFallback";
import { PROFILE_MODAL_Z_INDEX } from "../../../../components/ui/styles/commonStyle";
import { preloadableLazy } from "../../../../utils/preloadableLazy";
import type { UserProfile as UserProfileBody } from "./ModalUserProfile";

type Props = ComponentProps<typeof UserProfileBody>;

const Fallback = (props: Props) =>
    props.openUserProfile
        ? createElement(ModalLoadingFallback, {
              size: "profile",
              zIndex: props.zIndex ?? PROFILE_MODAL_Z_INDEX,
              fullScreenOnMobile: true,
              onClose: () => props.setOpenUserProfile(false),
          })
        : null;

export const UserProfileDialog = preloadableLazy<Props>(
    () => import("./ModalUserProfile").then((m) => m.UserProfile),
    Fallback,
    (props) =>
        createElement(DialogLoadFailed, {
            open: props.openUserProfile,
            onClose: () => props.setOpenUserProfile(false),
        })
);

/**
 * A person's profile, for the screens that are part of the first load (MIP-3729). Nothing is drawn
 * until it is first asked for; then it stays mounted, as it did when it came with the screen.
 */
export const UserProfile = (props: Props) => {
    const [wanted, setWanted] = useState(props.openUserProfile);
    if (props.openUserProfile && !wanted) setWanted(true);
    return wanted ? createElement(UserProfileDialog.Component, props) : null;
};
