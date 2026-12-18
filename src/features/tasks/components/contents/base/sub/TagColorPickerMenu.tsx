import React from "react";
import PaletteIcon from "@mui/icons-material/Palette";
import { Box, Dropdown, IconButton, MenuButton } from "@mui/joy";

import { MenuRow, MenuSurface } from "../../../../../../components/ui/MoreMenu";
import { useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { g } from "../../../../../../theme/tokens";
import { TagColorOption } from "../../../../../../types/tasks";
import { getContrastTextColor } from "../../../../utils/contrastTextColor";
import { BASE_COLORS, type TagColorKey } from "./tagColorPalette";

const COLORS: (TagColorOption & { key: TagColorKey })[] = BASE_COLORS.map((color) => ({
    ...color,
    textColor: getContrastTextColor(color.value),
}));

type ColorPickerMenuProps = {
    onSelectColor: (color: TagColorOption) => void;
    // Layer for the portaled Joy Menu. Defaults to 10010 (the tag-manage
    // modal's layer). A host whose modal sits higher — e.g. the custom-
    // fields manager opened above a UrlLinkModal preview — passes its own
    // popup z so the palette clears the dialog. See [[frontend-zindex-stacking-map]].
    zIndex?: number;
};

export const ColorPickerMenu: React.FC<ColorPickerMenuProps> = ({
    onSelectColor,
    zIndex = 10010,
}) => {
    const { t } = useTranslation(withTasks);
    // A Dropdown + MenuButton like every other menu: Joy then moves focus into the menu
    // on open, and Escape closes the menu and returns focus to the button. With an
    // `anchorEl` and `open` held here, focus stayed on the button (Arrow keys did
    // nothing) and Escape went on to close the whole Manage Tags dialog (MIP-1202).
    return (
        <Dropdown>
            <MenuButton
                aria-label={t.common.editor.colors}
                slots={{ root: IconButton }}
                slotProps={{
                    root: {
                        variant: "outlined",
                        color: "neutral",
                        size: "sm",
                        sx: { ml: "5px" },
                    },
                }}
            >
                <PaletteIcon />
            </MenuButton>

            <MenuSurface placement="bottom-start" sx={{ maxHeight: "300px" }} zIndex={zIndex}>
                {COLORS.map((color) => (
                    <MenuRow
                        key={color.name}
                        icon={
                            <Box
                                component="span"
                                sx={{
                                    display: "inline-block",
                                    width: 16,
                                    height: 16,
                                    borderRadius: g.radius.full,
                                    backgroundColor: color.value,
                                    border: `1px solid ${g.border.strong}`,
                                }}
                            />
                        }
                        onClick={() => onSelectColor(color)}
                    >
                        {t.tasks.tagColors[color.key]}
                    </MenuRow>
                ))}
            </MenuSurface>
        </Dropdown>
    );
};
