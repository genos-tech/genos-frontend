import { useEffect } from "react";
import { Box, CssBaseline } from "@mui/joy";

import { AccountSettingsSection } from "../../components/layout/AccountSettingsSection";
import { ThemePreferenceProvider } from "../../hooks/common/useThemePreference";
import { I18nProvider } from "../../i18n";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";
import { tellApp } from "./webPart";

/**
 * `/workspace/account`: leaving teams and deleting the account, without a workspace around it.
 * The settings open only in a team, and the phone app sends here whoever is in none (MIP-4165).
 */
export default function AccountPage() {
    useEffect(() => tellApp({ type: "ready" }), []);
    return (
        <ColorThemeProvider>
            <ThemePreferenceProvider>
                <CssBaseline />
                <I18nProvider>
                    <Box
                        component="main"
                        sx={{
                            height: "var(--app-vh)",
                            overflowY: "auto",
                            px: 2,
                            py: 2,
                            pb: "calc(16px + env(safe-area-inset-bottom, 0px))",
                        }}
                    >
                        <Box sx={{ maxWidth: 640, mx: "auto" }}>
                            <AccountSettingsSection />
                        </Box>
                    </Box>
                </I18nProvider>
            </ThemePreferenceProvider>
        </ColorThemeProvider>
    );
}
