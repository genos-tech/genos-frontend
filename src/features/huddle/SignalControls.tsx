/** "React" and "Raise hand" under the full view of a call (MIP-3964). */
import AddReactionOutlinedIcon from "@mui/icons-material/AddReactionOutlined";
import BackHandOutlinedIcon from "@mui/icons-material/BackHandOutlined";
import BackHandRoundedIcon from "@mui/icons-material/BackHandRounded";
import { Dropdown, IconButton, MenuButton } from "@mui/joy";

import { MenuRow, MenuSurface } from "../../components/ui/menu/MenuParts";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g } from "../../theme/tokens";
import { raiseHand, react, REACTIONS, useSignals } from "./callSignals";
import { Control } from "./HuddleControls";

/** Over the full view of a call (1290). */
const LIST_Z_INDEX = 1300;

export const SignalControls = ({ disabled }: { disabled: boolean }) => {
    const words = useTranslation(withHuddle).t.huddle.live;
    const canSend = useSignals((s) => s.canSend);
    const myHand = useSignals((s) => s.myHand);
    if (!canSend) return null;
    return (
        <>
            <Dropdown>
                <MenuButton
                    disabled={disabled}
                    slots={{ root: IconButton }}
                    slotProps={{
                        root: {
                            "aria-label": words.react,
                            variant: "plain",
                            sx: {
                                width: 48,
                                height: 48,
                                borderRadius: g.radius.full,
                                border: `1px solid ${g.border.default}`,
                                color: g.text.secondary,
                                "&:focus-visible": focusRing,
                            },
                        },
                    }}
                >
                    <AddReactionOutlinedIcon sx={{ fontSize: 22 }} />
                </MenuButton>
                <MenuSurface
                    placement="top"
                    sx={{ flexDirection: "row", "--List-padding": "4px" }}
                    zIndex={LIST_Z_INDEX}
                >
                    {REACTIONS.map((emoji) => (
                        <MenuRow
                            key={emoji}
                            sx={{ fontSize: 22, minWidth: 44, minHeight: 44, px: 1 }}
                            onClick={() => react(emoji)}
                        >
                            {emoji}
                        </MenuRow>
                    ))}
                </MenuSurface>
            </Dropdown>
            <Control
                disabled={disabled}
                icon={myHand ? <BackHandRoundedIcon /> : <BackHandOutlinedIcon />}
                label={myHand ? words.lowerHand : words.raiseHand}
                look={myHand ? "on" : "plain"}
                round
                onClick={() => raiseHand(!myHand)}
            />
        </>
    );
};
