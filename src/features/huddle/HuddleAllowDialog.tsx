import { Box, Button } from "@mui/joy";

import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { browserKind } from "./browserKind";
import { HUDDLE_BAR_Z_INDEX } from "./HuddleBar";

type Props = { open: boolean; onClose: () => void; onDone: () => void };

/** How to allow the microphone and camera in this browser: two steps, then try again. */
export const HuddleAllowDialog = ({ open, onClose, onDone }: Props) => {
    const words = useTranslation(withHuddle).t.huddle.allow;
    const kind = browserKind();
    const steps = words[kind];
    return (
        <ModalFrame
            open={open}
            size="sm"
            title={words.title}
            // Under the call line, so mute and leave stay usable; over everything else, because
            // the button that opens it is on the line and can be pressed over any dialog.
            zIndex={HUDDLE_BAR_Z_INDEX - 1}
            actions={
                kind === "desktop" ? undefined : (
                    <Button size="sm" onClick={onDone}>
                        {words.done}
                    </Button>
                )
            }
            onClose={onClose}
        >
            <Box sx={{ ...type("body-md"), color: g.text.primary }}>
                {words.intro}
                <Box
                    component="ol"
                    sx={{ my: 1.5, paddingInlineStart: "20px", listStyle: "decimal" }}
                >
                    <Box component="li" sx={{ mb: 0.75 }}>
                        {steps.open}
                    </Box>
                    <li>{steps.allow}</li>
                </Box>
                {kind !== "desktop" && (
                    <Box sx={{ ...type("body-sm"), color: g.text.secondary }}>{words.system}</Box>
                )}
            </Box>
        </ModalFrame>
    );
};
