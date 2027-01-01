import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import CheckRounded from "@mui/icons-material/CheckRounded";
import { Box, Button, CssBaseline, Typography } from "@mui/joy";

import genosLogo from "../../assets/genos-logo.png";
import { LoadingDots } from "../../components/ui/misc/LoadingIndicator";
import { useAuth } from "../../context/authState";
import { useLatestRef } from "../../hooks/common/useLatestRef";
import { I18nProvider, useTranslation } from "../../i18n";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";
import { g } from "../../theme/tokens";
import { holdBootstrap } from "../bootstrap/bootstrapAdapter";
import { mayBeLinked } from "./linkedApp";
import { askAgain, handOver, takeArrival, TOO_LATE_MS } from "./openLinksInApp";

/** How long the button shows that its click asked the app. */
const ASKED_MARK_MS = 2_000;

type View = "asking" | "app" | "browser";
type Again = "idle" | "asking" | "asked" | "notRunning" | "failed";

/** The page in place of the workspace while the Mac app has the link. It says what was asked: the
 *  browser cannot know whether the app opened. */
const OpeningInAppPage = ({
    accessToken,
    path,
    stillWanted,
    onUseBrowser,
}: {
    accessToken: string | null;
    path: string;
    stillWanted: () => boolean;
    onUseBrowser: () => void;
}) => {
    const { t } = useTranslation();
    const [again, setAgain] = useState<Again>("idle");
    const text = t.services.notifications.linkedApp;

    useEffect(() => {
        if (again !== "asked") return;
        const id = window.setTimeout(() => setAgain("idle"), ASKED_MARK_MS);
        return () => window.clearTimeout(id);
    }, [again]);

    // "Open in the app" asks once more, for a browser that dropped the first request.
    const openInApp = () => {
        if (!accessToken) return;
        setAgain("asking");
        void askAgain(accessToken, path, stillWanted).then(setAgain);
    };
    const headline =
        again === "notRunning" ? text.notRunning : again === "failed" ? text.retry : text.asked;

    return (
        <Box
            component="main"
            sx={{
                alignItems: "center",
                bgcolor: g.surface.default,
                display: "flex",
                flexDirection: "column",
                gap: 3,
                justifyContent: "center",
                minHeight: "var(--app-vh)",
                p: 3,
                textAlign: "center",
            }}
        >
            <Box alt="Genos" component="img" src={genosLogo} sx={{ height: 61, width: 64 }} />
            <Box role="status">
                <Typography component="h1" level="h3">
                    {headline}
                </Typography>
            </Box>
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 1.5,
                    maxWidth: 320,
                    width: "100%",
                }}
            >
                <Button
                    loading={again === "asking"}
                    loadingPosition="start"
                    size="lg"
                    startDecorator={again === "asked" ? <CheckRounded /> : undefined}
                    onClick={openInApp}
                >
                    {text.openInApp}
                </Button>
                <Button color="neutral" size="lg" variant="outlined" onClick={onUseBrowser}>
                    {text.openHere}
                </Button>
            </Box>
        </Box>
    );
};

const Waiting = () => {
    const { t } = useTranslation();
    return (
        <Box
            sx={{
                alignItems: "center",
                display: "flex",
                justifyContent: "center",
                minHeight: "var(--app-vh)",
            }}
        >
            <LoadingDots label={t.common.feedback.loading} />
        </Box>
    );
};

/**
 * A link that arrived from another program is handed to the Mac app (MIP-3779). The workspace (the
 * children) is then not mounted and the bootstrap is held, so nothing of it is loaded or shown,
 * until the person chooses the browser. Every other load passes through at once, as does a browser
 * known not to be linked. While the app is asked about, only the loading dots show.
 */
export const OpenInAppGate = ({ children }: { children: ReactNode }) => {
    const { accessToken } = useAuth();
    const [arrival] = useState(takeArrival);
    const [view, setView] = useState<View>(() => {
        if (!arrival || !mayBeLinked() || !navigator.onLine) return "browser";
        holdBootstrap(true);
        return "asking";
    });
    const asked = useRef(false);
    const viewNow = useLatestRef(view);
    // Released before the workspace mounts: its own effects run before any of this component's.
    const showInBrowser = useCallback(() => {
        holdBootstrap(false);
        setView("browser");
    }, []);
    useEffect(() => () => holdBootstrap(false), []);

    // A server or a sign-in renewal that does not answer must not keep the page away.
    useEffect(() => {
        if (view !== "asking") return;
        const left = Math.max(0, TOO_LATE_MS - performance.now());
        const id = window.setTimeout(showInBrowser, left);
        return () => window.clearTimeout(id);
    }, [view, showInBrowser]);

    useEffect(() => {
        if (view !== "asking" || asked.current || !accessToken || !arrival) return;
        asked.current = true;
        const stillWanted = () => viewNow.current === "asking";
        void handOver(accessToken, arrival, stillWanted).then((done) => {
            if (!stillWanted()) return;
            if (done) setView("app");
            else showInBrowser();
        });
    }, [accessToken, arrival, view, viewNow, showInBrowser]);

    if (view === "browser" || !arrival) return children;
    return (
        <ColorThemeProvider>
            <CssBaseline />
            <I18nProvider>
                {view === "app" ? (
                    <OpeningInAppPage
                        accessToken={accessToken}
                        path={arrival.path}
                        stillWanted={() => viewNow.current === "app"}
                        onUseBrowser={showInBrowser}
                    />
                ) : (
                    <Waiting />
                )}
            </I18nProvider>
        </ColorThemeProvider>
    );
};
