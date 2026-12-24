import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isLive, onLiveChange } from "../../services/channel/liveConnection";
import {
    fetchAppLink,
    forgetLinkOf,
    isShownElsewhere,
    noteLinkRequest,
    onAppCard,
    openApp,
    removeAppLink,
    requestAppLink,
    sayAppRuns,
    sayAppStopped,
    takeLinkRequest,
    type SignedInDevice,
} from "../../services/notifications/linkedApp";
import type { NotificationManager } from "../../services/notifications/notificationManager";
import { getDeviceId } from "../../utils/deviceId";
import { useLatestRef } from "./useLatestRef";

const RUNS_MS = 45_000;
const LOOK_FOR_LINK_MS = 2_000;
/** The browser asks the person whether it may open the app; the app may have to start. */
const LOOK_FOR_LINK_TIMES = 45;

export type LinkResult = "linked" | "failed";

export interface LinkedAppState {
    linked: boolean;
    /** The person has the app. Only a browser asks. */
    appSeen: boolean;
    /** The browser waits for the app to answer. */
    linking: boolean;
    link: () => void;
    unlink: () => void;
    /** What came of a link the app was opened for, until the message is closed. */
    linkResult: LinkResult | null;
    closeLinkResult: () => void;
}

// Read before the router leaves the address the app was opened with.
noteLinkRequest();

/** The link between this browser and the Mac app, or between the app and its browsers. */
export const useLinkedApp = ({
    manager,
    accessToken,
    getToken,
    session,
    enabled,
}: {
    manager: NotificationManager;
    accessToken: string | null | undefined;
    getToken: () => string | null;
    /** Who is signed in; empty when nobody is. */
    session: string;
    /** Cards are allowed and switched on here. */
    enabled: boolean;
}): LinkedAppState => {
    const inApp = !!window.genosDesktop;
    const [linked, setLinked] = useState(false);
    const [appSeen, setAppSeen] = useState(false);
    const [linking, setLinking] = useState(false);
    const [linkResult, setLinkResult] = useState<LinkResult | null>(null);

    // Nobody is signed in, or somebody else: the link goes, and the next person starts afresh.
    const device = useRef<SignedInDevice | null>(null);
    const lastSession = useRef(session);
    const linkedRef = useLatestRef(linked);
    useEffect(() => {
        if (lastSession.current === session) return;
        lastSession.current = session;
        if (linkedRef.current) forgetLinkOf(device.current);
        setLinked(false);
        setAppSeen(false);
        setLinking(false);
    }, [session, linkedRef]);
    // After the one above, which needs the previous one.
    useEffect(() => {
        if (accessToken) device.current = { token: accessToken, deviceId: getDeviceId() };
    }, [accessToken]);

    // The app: answer the browser that opened it.
    useEffect(() => {
        if (!inApp || !session || !takeLinkRequest()) return;
        void requestAppLink(getToken(), "app").then((ok) => {
            setLinkResult(ok ? "linked" : "failed");
            if (ok) setLinked(true);
        });
    }, [inApp, session, getToken]);

    // The app: say that it runs, once so the browser can offer the link, then for as long as one
    // is linked. Without the live connection it hears nothing and leaves the cards to the browser.
    const sayRef = useRef<() => void>(() => {});
    useEffect(() => {
        if (!inApp || !session || !enabled) return;
        let said = false;
        const say = async () => {
            if (!isLive()) return;
            said = true;
            const answer = await sayAppRuns(getToken());
            if (answer !== null) setLinked(answer);
        };
        const stop = () => {
            if (said) sayAppStopped(device.current);
            said = false;
        };
        const onLive = () => (isLive() ? void say() : stop());
        void say();
        sayRef.current = () => void say();
        const offLive = onLiveChange(onLive);
        window.addEventListener("pagehide", stop);
        return () => {
            offLive();
            sayRef.current = () => {};
            window.removeEventListener("pagehide", stop);
            stop();
        };
    }, [inApp, session, enabled, getToken]);
    // Apart from the above: a withdrawal and a new report sent together could arrive swapped.
    useEffect(() => {
        if (!inApp || !linked) return;
        const timer = setInterval(() => sayRef.current(), RUNS_MS);
        return () => clearInterval(timer);
    }, [inApp, linked]);

    // The browser: is it linked?
    useEffect(() => {
        if (inApp || !session || !enabled) return;
        let gone = false;
        const look = async () => {
            const answer = await fetchAppLink(getToken());
            if (gone || !answer) return;
            setLinked(answer.linked);
            setAppSeen(answer.appSeen);
        };
        void look();
        // The app may have undone it meanwhile.
        const onFocus = () => void look();
        window.addEventListener("focus", onFocus);
        return () => {
            gone = true;
            window.removeEventListener("focus", onFocus);
        };
    }, [inApp, session, enabled, getToken]);

    // The browser: the app was opened, wait for its answer.
    useEffect(() => {
        if (!linking) return;
        let left = LOOK_FOR_LINK_TIMES;
        const timer = setInterval(() => {
            if (--left < 0) return setLinking(false);
            void fetchAppLink(getToken()).then((answer) => {
                if (!answer?.linked) return;
                setLinked(true);
                setLinking(false);
            });
        }, LOOK_FOR_LINK_MS);
        return () => clearInterval(timer);
    }, [linking, getToken]);

    useEffect(() => {
        if (!linked || !session) return;
        manager.setOtherHalf((tag) => isShownElsewhere(getToken(), tag));
        return () => manager.setOtherHalf(null);
    }, [manager, linked, session, getToken]);

    useEffect(
        () => (inApp ? onAppCard((card) => void manager.showHanded(card)) : undefined),
        [inApp, manager]
    );

    const link = useCallback(() => {
        void requestAppLink(getToken(), "browser").then((ok) => {
            if (!ok) return;
            setLinking(true);
            openApp();
        });
    }, [getToken]);
    const unlink = useCallback(() => {
        void removeAppLink(getToken()).then((ok) => {
            if (!ok) return;
            setLinked(false);
            setLinkResult(null);
        });
    }, [getToken]);
    const closeLinkResult = useCallback(() => setLinkResult(null), []);

    return useMemo(
        () => ({ linked, appSeen, linking, link, unlink, linkResult, closeLinkResult }),
        [linked, appSeen, linking, link, unlink, linkResult, closeLinkResult]
    );
};
