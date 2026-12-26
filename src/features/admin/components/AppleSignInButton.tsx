import { Box, Button } from "@mui/joy";

import logoOnBlack from "../../../assets/apple/logo-on-black.png";
import logoOnWhite from "../../../assets/apple/logo-on-white.png";

// The height of the other sign-in buttons on the page.
const HEIGHT = 45;

interface Props {
    label: string;
    /** The page is dark: Apple's button is then the white one. */
    dark: boolean;
    onClick: () => void;
}

/**
 * Sign in with Apple, drawn by Apple's rules for a button of our own: black on a light page and
 * white on a dark one, Apple's logo file as tall as the button, one of Apple's titles in the
 * system font at 43% of the height, and no smaller than the other sign-in buttons. The two colours
 * are Apple's, so they are not theme tokens.
 */
export const AppleSignInButton = ({ label, dark, onClick }: Props) => {
    const background = dark ? "white" : "black";
    const foreground = dark ? "black" : "white";
    return (
        <Button
            variant="plain"
            startDecorator={
                <Box
                    alt=""
                    component="img"
                    src={dark ? logoOnWhite : logoOnBlack}
                    sx={{ height: HEIGHT, width: HEIGHT, display: "block" }}
                />
            }
            sx={{
                "--Button-gap": "0px",
                minHeight: HEIGHT,
                py: 0,
                px: 1,
                borderRadius: "12px",
                fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
                fontSize: `${Math.round(HEIGHT * 0.43)}px`,
                fontWeight: 500,
                backgroundColor: background,
                color: foreground,
                "&:hover": { backgroundColor: background, opacity: 0.85 },
                "&:active": { backgroundColor: background, opacity: 0.7 },
            }}
            fullWidth
            onClick={onClick}
        >
            {label}
        </Button>
    );
};
