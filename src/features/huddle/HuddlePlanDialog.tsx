import { Box, Button } from "@mui/joy";
import { useNavigate } from "react-router-dom";

import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { PLANS_PATH } from "../billing/billingPaths";
import { canBuyHere } from "../webPart/webPart";
import { setCallState } from "./callStore";
import { HUDDLE_BAR_Z_INDEX } from "./layers";

const close = () => setCallState({ needsPlan: false });

/** In place of the window before a huddle, for somebody whose plan only lets them join (MIP-4072). */
export const HuddlePlanDialog = () => {
    const words = useTranslation(withHuddle).t.huddle.plan;
    const navigate = useNavigate();
    return (
        <ModalFrame
            size="sm"
            title={words.needsPlanTitle}
            // Like `HuddleAllowDialog`: "Call back" is on a card that can stand over any dialog.
            zIndex={HUDDLE_BAR_Z_INDEX - 1}
            actions={
                canBuyHere() && (
                    <Button
                        size="sm"
                        onClick={() => {
                            close();
                            navigate(PLANS_PATH);
                        }}
                    >
                        {words.seePlans}
                    </Button>
                )
            }
            open
            onClose={close}
        >
            <Box sx={{ ...type("body-md"), color: g.text.primary }}>{words.needsPlanBody}</Box>
        </ModalFrame>
    );
};
