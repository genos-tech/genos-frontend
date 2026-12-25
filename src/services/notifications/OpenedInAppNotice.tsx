import { useEffect, useRef, useState } from "react";
import CheckRounded from "@mui/icons-material/CheckRounded";
import LaptopMacRounded from "@mui/icons-material/LaptopMacRounded";
import { Box, Button, Typography } from "@mui/joy";

import { Toast } from "../../components/ui/feedback/Toast";
import { useTranslation } from "../../i18n";
import { g, type } from "../../theme/tokens";
import { askAgain, handOver, takeArrival } from "./openLinksInApp";

/** How long the button shows that its click asked the app. */
const ASKED_MARK_MS = 2_000;

type Again = "idle" | "asking" | "asked" | "notRunning" | "failed";

/**
 * A link that arrived from another program is handed to the Mac app (MIP-3779), and the page says
 * so. It says what was asked, not that the app opened, which the browser cannot know. "Open in the
 * app" asks once more, for a browser that dropped the first request. The page stays usable: the
 * banner takes no clicks but its buttons'.
 */
export const OpenedInAppNotice = ({ accessToken }: { accessToken: string | null | undefined }) => {
    const { t } = useTranslation();
    /** The address the app was asked for; `null`: no notice. */
    const [path, setPath] = useState<string | null>(null);
    const [again, setAgain] = useState<Again>("idle");
    const open = useRef(false);

    useEffect(() => {
        if (!accessToken) return;
        const arrival = takeArrival();
        if (!arrival) return;
        void handOver(accessToken, arrival).then((done) => {
            if (!done) return;
            open.current = true;
            setPath(arrival.path);
        });
    }, [accessToken]);

    useEffect(() => {
        if (again !== "asked") return;
        const id = window.setTimeout(() => setAgain("idle"), ASKED_MARK_MS);
        return () => window.clearTimeout(id);
    }, [again]);

    if (path === null || !accessToken) return null;
    const text = t.services.notifications.linkedApp;
    const openInApp = () => {
        setAgain("asking");
        void askAgain(accessToken, path, () => open.current).then(setAgain);
    };
    const headline =
        again === "notRunning" ? text.notRunning : again === "failed" ? text.retry : text.asked;
    return (
        <Toast actions={null} duration={null} icon={<LaptopMacRounded />} placement="top" open>
            <Typography sx={{ ...type("title-sm"), color: g.text.primary }}>{headline}</Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.75 }}>
                <Button
                    loading={again === "asking"}
                    loadingPosition="start"
                    size="sm"
                    startDecorator={again === "asked" ? <CheckRounded /> : undefined}
                    onClick={openInApp}
                >
                    {text.openInApp}
                </Button>
                <Button
                    color="neutral"
                    size="sm"
                    variant="outlined"
                    onClick={() => {
                        open.current = false;
                        setPath(null);
                    }}
                >
                    {text.openHere}
                </Button>
            </Box>
        </Toast>
    );
};
