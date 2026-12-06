import { useTheme } from "@mui/joy/styles";
import { useMediaQuery } from "@mui/material";

// True when the viewport is narrower than MUI Joy's `md` breakpoint (900px).
// Single source of truth for "mobile vs desktop" layout decisions across the app.
export const useIsMobile = (): boolean => {
    const theme = useTheme();
    return useMediaQuery(theme.breakpoints.down("md"));
};

// True at 480px and narrower: the width at which the note editor's left gutter is halved (the phone
// block in `App.css`, MIP-2928). A plain media query, not a breakpoint of the theme.
export const useIsPhoneEditor = (): boolean => useMediaQuery("(max-width: 480px)");
