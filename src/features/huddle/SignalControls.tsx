/** "React", with "Raise hand" in it, under the call window (MIP-3964). */
import AddReactionOutlinedIcon from "@mui/icons-material/AddReactionOutlined";
import BackHandOutlinedIcon from "@mui/icons-material/BackHandOutlined";
import BackHandRoundedIcon from "@mui/icons-material/BackHandRounded";
import { Box, Dropdown, IconButton, ListItemDecorator, MenuButton } from "@mui/joy";

import { AppTooltip } from "../../components/ui/AppTooltip";
import { MenuDivider, MenuRow, MenuSurface } from "../../components/ui/menu/MenuParts";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g } from "../../theme/tokens";
import { raiseHand, react, REACTIONS, useSignals } from "./callSignals";
import { CALL_MENU_Z_INDEX } from "./DeviceMenu";

/** The emoji side by side, then the hand. Both reach the people in the call only. */
export const SignalRows = ({ disabled }: { disabled: boolean }) => {
    const words = useTranslation(withHuddle).t.huddle.live;
    const myHand = useSignals((s) => s.myHand);
    const Hand = myHand ? BackHandRoundedIcon : BackHandOutlinedIcon;
    return (
        <>
            <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", px: 0.5 }}>
                {REACTIONS.map((emoji) => (
                    <MenuRow
                        key={emoji}
                        disabled={disabled}
                        sx={{
                            fontSize: 22,
                            minWidth: 44,
                            minHeight: 44,
                            px: 0.5,
                            justifyContent: "center",
                        }}
                        onClick={() => react(emoji)}
                    >
                        {emoji}
                    </MenuRow>
                ))}
            </Box>
            <MenuDivider />
            <MenuRow disabled={disabled} onClick={() => raiseHand(!myHand)}>
                <ListItemDecorator>
                    <Hand sx={{ fontSize: 18 }} />
                </ListItemDecorator>
                {myHand ? words.lowerHand : words.raiseHand}
            </MenuRow>
        </>
    );
};

export const ReactMenu = ({ disabled }: { disabled: boolean }) => {
    const words = useTranslation(withHuddle).t.huddle.live;
    const myHand = useSignals((s) => s.myHand);
    return (
        <Dropdown>
            <AppTooltip size="sm" title={words.react}>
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
                                // A hand I hold up shows on the button that lowers it.
                                color: myHand ? g.accent.text : g.text.secondary,
                                background: myHand ? g.accent.subtle : "transparent",
                                "--Icon-color": "currentColor",
                                "&:focus-visible": focusRing,
                            },
                        },
                    }}
                >
                    {myHand ? (
                        <BackHandRoundedIcon sx={{ fontSize: 22 }} />
                    ) : (
                        <AddReactionOutlinedIcon sx={{ fontSize: 22 }} />
                    )}
                </MenuButton>
            </AppTooltip>
            <MenuSurface placement="top" sx={{ maxWidth: 300 }} zIndex={CALL_MENU_Z_INDEX}>
                <SignalRows disabled={disabled} />
            </MenuSurface>
        </Dropdown>
    );
};
