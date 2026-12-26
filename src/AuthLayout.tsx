import { Outlet } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { PublicPageLoadFailed } from "./components/ui/feedback/ScreenLoadFailed";
import { DesktopSignInBridge } from "./features/desktop/DesktopSignInBridge";
import { inWebPart } from "./features/webPart/webPart";
import { screenWhenLoaded } from "./utils/preloadableLazy";

const WebPartGuard = screenWhenLoaded(
    () => import("./features/webPart/WebPartGuard").then((module) => module.default),
    PublicPageLoadFailed
);

// Layout for everything that needs access to AuthContext (the sign-in /
// sign-up flows, the authenticated workspace, join-team, the 404 page).
// Public marketing pages such as /home are intentionally rendered OUTSIDE
// this layout so AuthProvider never mounts on them — that means no token
// refresh, no forced sign-out redirect, and no useAuth dependency.
export const AuthLayout = () => (
    <AuthProvider>
        {/* The desktop app only; nothing in a browser. */}
        <DesktopSignInBridge />
        {/* Inside a screen of the phone app only (MIP-3500). */}
        {inWebPart() && <WebPartGuard />}
        <Outlet />
    </AuthProvider>
);
