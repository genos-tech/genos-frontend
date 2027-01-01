import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import { List, ListItem, ListItemButton, ListItemContent } from "@mui/joy";

import { TOUCH_TARGET } from "../../../components/ui/touchTargets";
import type { BarAction } from "../../webPart/appBar";

/**
 * What a project can set up and the phone app has no screen of its own for (MIP-4176): one row
 * for each, which opens its dialog.
 */
export const ProjectSetupList = ({ actions }: { actions: BarAction[] }) => (
    <List sx={{ overflowY: "auto", height: "100%", py: 1, "--ListItem-paddingX": "16px" }}>
        {actions.map(({ id, label, onPress }) => (
            <ListItem key={id}>
                <ListItemButton sx={{ minHeight: TOUCH_TARGET }} onClick={onPress}>
                    <ListItemContent>{label}</ListItemContent>
                    <KeyboardArrowRightRoundedIcon
                        sx={{ '[dir="rtl"] &': { transform: "scaleX(-1)" } }}
                    />
                </ListItemButton>
            </ListItem>
        ))}
    </List>
);
