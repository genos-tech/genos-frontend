import { Box, Button } from "@mui/joy";

import logoOnWhite from "../../../assets/apple/logo-on-white.png";

// The height of the other sign-in buttons on the page.
const HEIGHT = 45;

export interface AppleSignInButtonProps {
    label: string;
    /** On a dark page the white box stands out by itself; on a light one it needs an outline. */
    dark: boolean;
    onClick: () => void;
}

/**
 * Sign in with Apple, drawn by Apple's rules for a button of our own: white with an outline on a
 * light page and white on a dark one (black is not allowed there), Apple's logo file as tall as
 * the button, one of Apple's titles in the system font at 43% of the height, and no smaller than
 * the other sign-in buttons. The two colours are Apple's, so they are not theme tokens.
 */
export const AppleSignInButton = ({ label, dark, onClick }: AppleSignInButtonProps) => {
    const background = "white";
    return (
        <Button
            variant="plain"
            startDecorator={
                <Box
                    alt=""
                    component="img"
                    src={logoOnWhite}
                    // Inside the outline, so that the button is no taller than the others.
                    sx={{ height: HEIGHT - 2, width: HEIGHT - 2, display: "block" }}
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
                color: "black",
                border: dark ? "none" : "1px solid black",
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
