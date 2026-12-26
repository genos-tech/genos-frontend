import PictureInPictureAltRoundedIcon from "@mui/icons-material/PictureInPictureAltRounded";

import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { Control } from "./HuddleControls";
import { canOpenMiniWindow, closeMiniWindow, openMiniWindow, useMiniWindow } from "./miniWindow";

/** Opens and closes the mini window; nothing where the browser has no such window. */
export const MiniWindowControl = ({ chatName }: { chatName: string }) => {
    const words = useTranslation(withHuddle).t.huddle.controls;
    const isOpen = useMiniWindow() !== null;
    if (!canOpenMiniWindow()) return null;
    return (
        <Control
            icon={<PictureInPictureAltRoundedIcon />}
            label={isOpen ? words.closeMini : words.openMini}
            look={isOpen ? "on" : "plain"}
            onClick={() => (isOpen ? closeMiniWindow() : void openMiniWindow(chatName))}
        />
    );
};
