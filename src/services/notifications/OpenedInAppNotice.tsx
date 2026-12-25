import { useEffect, useState } from "react";
import LaptopMacRounded from "@mui/icons-material/LaptopMacRounded";
import { Button, Typography } from "@mui/joy";

import { Toast } from "../../components/ui/feedback/Toast";
import { useTranslation } from "../../i18n";
import { g, type } from "../../theme/tokens";
import { handOver, takeArrival } from "./openLinksInApp";

/**
 * A link that arrived from another program is handed to the Mac app (MIP-3779), and the page says
 * so. It says what was asked, not that the app opened, which the browser cannot know. The page
 * stays usable: the banner takes no clicks but its button's.
 */
export const OpenedInAppNotice = ({ accessToken }: { accessToken: string | null | undefined }) => {
    const { t } = useTranslation();
    const [asked, setAsked] = useState(false);

    useEffect(() => {
        if (!accessToken) return;
        const arrival = takeArrival();
        if (arrival) void handOver(accessToken, arrival).then((done) => done && setAsked(true));
    }, [accessToken]);

    if (!asked) return null;
    const text = t.services.notifications.linkedApp;
    return (
        <Toast
            duration={null}
            icon={<LaptopMacRounded />}
            placement="top"
            actions={
                <Button
                    color="neutral"
                    size="sm"
                    sx={{ flexShrink: 0 }}
                    variant="outlined"
                    onClick={() => setAsked(false)}
                >
                    {text.openHere}
                </Button>
            }
            open
        >
            <Typography sx={{ ...type("title-sm"), color: g.text.primary }}>
                {text.asked}
            </Typography>
        </Toast>
    );
};
