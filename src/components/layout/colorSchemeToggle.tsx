import * as React from "react";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeIcon from "@mui/icons-material/LightMode";
import IconButton, { IconButtonProps } from "@mui/joy/IconButton";
import { useColorScheme } from "@mui/joy/styles";

import {
    THEME_PREFERENCE_STORAGE_KEY,
    ThemePreferenceContext,
} from "../../hooks/common/themePreferenceContext";
import { useTranslation } from "../../i18n";
import { AppTooltip } from "../ui/AppTooltip";

export const ColorSchemeToggle = (props: IconButtonProps) => {
    const { onClick, sx, ...other } = props;
    const { mode, setMode } = useColorScheme();
    const stored = React.useContext(ThemePreferenceContext);
    // Through the stored preference (same as Settings > General > Theme), so the
    // choice survives a reload and follows the account. The signed-out pages have no
    // provider (MIP-4304): there Joy keeps the choice for the reload, and it is stored
    // where the app looks for it after sign-in.
    const choose = (next: "light" | "dark") => {
        if (stored) {
            stored.setPreference(next);
            return;
        }
        setMode(next);
        window.localStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, next);
    };
    const { t } = useTranslation();
    const [mounted, setMounted] = React.useState(false);
    React.useEffect(() => {
        setMounted(true);
    }, []);
    if (!mounted) {
        return (
            <IconButton color="neutral" size="sm" variant="outlined" {...other} sx={sx} disabled />
        );
    }
    return (
        <AppTooltip placement="right-start" size="sm" title={t.common.ui.colorScheme.switchTheme}>
            <IconButton
                color="neutral"
                data-screenshot="toggle-mode"
                size="sm"
                variant="outlined"
                {...other}
                sx={[
                    mode === "dark"
                        ? { "& > *:first-of-type": { display: "none" } }
                        : { "& > *:first-of-type": { display: "initial" } },
                    mode === "light"
                        ? { "& > *:last-of-type": { display: "none" } }
                        : { "& > *:last-of-type": { display: "initial" } },
                    ...(Array.isArray(sx) ? sx : [sx]),
                ]}
                onClick={(event) => {
                    if (mode === "light") {
                        choose("dark");
                    } else {
                        choose("light");
                    }
                    onClick?.(event);
                }}
            >
                <DarkModeRoundedIcon />
                <LightModeIcon />
            </IconButton>
        </AppTooltip>
    );
};
