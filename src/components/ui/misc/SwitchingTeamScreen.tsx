import { Box, Typography } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { BootReloadButton, BootScreen } from "./InitialLoad";

/**
 * The boot screen while a team switch is under way (MIP-2776). `stalled`: it has taken too long,
 * so offer a reload rather than show the previous team's cache (MIP-2800).
 */
export const SwitchingTeamScreen = ({ stalled = false }: { stalled?: boolean }) => {
    const { t } = useTranslation();
    return (
        <BootScreen subtitle={t.common.initialLoad.switchingTeam}>
            {stalled && (
                <Box
                    sx={{
                        position: "absolute",
                        bottom: "15%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 2,
                        zIndex: 1,
                    }}
                >
                    <Typography
                        sx={{
                            fontSize: "0.9rem",
                            color: "common.white",
                            opacity: 0.6,
                            textAlign: "center",
                        }}
                    >
                        {t.common.initialLoad.takingLonger}
                    </Typography>
                    <BootReloadButton />
                </Box>
            )}
        </BootScreen>
    );
};
