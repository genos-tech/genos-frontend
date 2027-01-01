import { Box, Button } from "@mui/joy";

import logoOnWhite from "../../../assets/apple/logo-on-white.png";
import { rem } from "../../../theme/tokens";

// The height of the other sign-in buttons on the page.
const HEIGHT = 45;

export interface AppleSignInButtonProps {
    label: string;
    /** The outline of the other sign-in buttons. On a dark page the white box needs none. */
    borderColor: string;
    dark: boolean;
    onClick: () => void;
}

/**
 * Sign in with Apple, drawn as the other sign-in buttons within Apple's rules for a button of our
 * own: the outline, corners, font and size of the others are allowed; the box is white and the
 * logo and title are black (a white box on a dark page, where black is not allowed). Apple's logo
 * file is as tall as the button. The two colours are Apple's, so they are not theme tokens.
 */
export const AppleSignInButton = ({
    label,
    borderColor,
    dark,
    onClick,
}: AppleSignInButtonProps) => {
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
                fontSize: rem(15),
                fontWeight: 600,
                backgroundColor: background,
                color: "black",
                border: "1px solid",
                borderColor: dark ? background : borderColor,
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
