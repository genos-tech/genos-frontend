import PictureInPictureAltRoundedIcon from "@mui/icons-material/PictureInPictureAltRounded";

import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { Control } from "./HuddleControls";
import { canOpenMiniWindow, openMiniWindow } from "./miniWindow";

/** Puts the call into the mini window; nothing where the browser has no such window. */
export const MiniWindowControl = () => {
    const words = useTranslation(withHuddle).t.huddle.controls;
    if (!canOpenMiniWindow()) return null;
    return (
        <Control
            icon={<PictureInPictureAltRoundedIcon />}
            label={words.openMini}
            onClick={() => void openMiniWindow()}
        />
    );
};
