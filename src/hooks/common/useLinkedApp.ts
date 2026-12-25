import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isLive, onLiveChange } from "../../services/channel/liveConnection";
import {
    acceptAppLink,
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
    /** The linked app runs now. While it does not, the browser shows the cards. */
    running: boolean;
    /** The browser waits for the app to answer. */
    linking: boolean;
    undoing: boolean;
    /** The last click came to nothing. */
    failed: boolean;
    /** Ask the server again. The settings row does, since a browser whose notifications are off is
     *  not asked otherwise, and its link also opens Genos links in the app (MIP-3779). */
    look: () => void;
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
    const [running, setRunning] = useState(false);
    const [linking, setLinking] = useState(false);
    const [undoing, setUndoing] = useState(false);
    const [failed, setFailed] = useState(false);
    const [linkResult, setLinkResult] = useState<LinkResult | null>(null);

    // Goes up with every link, undo and sign-out: what was asked before it is out of date.
    const epoch = useRef(0);
    const fresh = useCallback(async <T>(request: Promise<T>): Promise<T | null> => {
        const asked = epoch.current;
        const answer = await request;
        return asked === epoch.current ? answer : null;
    }, []);

    // Nobody is signed in, or somebody else: the link goes, and the next person starts afresh.
    const device = useRef<SignedInDevice | null>(null);
    const lastSession = useRef(session);
    const linkedRef = useLatestRef(linked);
    useEffect(() => {
        if (lastSession.current === session) return;
        lastSession.current = session;
        epoch.current++;
        if (linkedRef.current) forgetLinkOf(device.current);
        setLinked(false);
        setRunning(false);
        setAppSeen(false);
        setLinking(false);
        setFailed(false);
    }, [session, linkedRef]);
    // After the one above, which needs the previous one.
    useEffect(() => {
        if (accessToken) device.current = { token: accessToken, deviceId: getDeviceId() };
    }, [accessToken]);

    // The app: say that it runs for as long as it can show cards. The server then hands it those its
    // page does not raise itself, and those of a linked browser (MIP-3666, MIP-3655). Without the
    // live connection it hears nothing and leaves the cards to the browser.
    const sayRef = useRef<() => void>(() => {});
    useEffect(() => {
        if (!inApp || !session || !enabled) return;
        let said = false;
        const say = async () => {
            if (!isLive()) return;
            said = true;
            const answer = await fresh(sayAppRuns(getToken()));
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
    }, [inApp, session, enabled, getToken, fresh]);
    // Apart from the above: a withdrawal and a new report sent together could arrive swapped.
    useEffect(() => {
        if (!inApp || !session || !enabled) return;
        const timer = setInterval(() => sayRef.current(), RUNS_MS);
        return () => clearInterval(timer);
    }, [inApp, session, enabled]);

    // The app: answer the browser that opened it.
    useEffect(() => {
        const code = inApp && session ? takeLinkRequest() : null;
        if (!code) return;
        void acceptAppLink(getToken(), code).then((ok) => {
            setLinkResult(ok ? "linked" : "failed");
            if (!ok) return;
            epoch.current++;
            setLinked(true);
            // The report at the start may have come before the link.
            sayRef.current();
        });
    }, [inApp, session, getToken]);

    const look = useCallback(() => {
        if (inApp || !session) return;
        void fresh(fetchAppLink(getToken())).then((answer) => {
            // With cards switched off here there is nothing to offer: only a link there already
            // is gets shown.
            if (!answer || (!enabled && !answer.linked)) return;
            setLinked(answer.linked);
            setRunning(answer.running);
            setAppSeen(answer.appSeen);
        });
    }, [inApp, session, enabled, getToken, fresh]);

    // The browser: is it linked?
    useEffect(() => {
        if (inApp || !session || !enabled) return;
        let gone = false;
        const look = async () => {
            const answer = await fresh(fetchAppLink(getToken()));
            if (gone || !answer) return;
            setLinked(answer.linked);
            setRunning(answer.running);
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
    }, [inApp, session, enabled, getToken, fresh]);

    // The browser: the app was opened, wait for its answer.
    useEffect(() => {
        if (!linking) return;
        let left = LOOK_FOR_LINK_TIMES;
        const timer = setInterval(() => {
            if (--left < 0) {
                setLinking(false);
                setFailed(true);
                return;
            }
            void fresh(fetchAppLink(getToken())).then((answer) => {
                if (!answer?.linked || !answer.running) return;
                setLinked(true);
                setRunning(true);
                setLinking(false);
            });
        }, LOOK_FOR_LINK_MS);
        return () => clearInterval(timer);
    }, [linking, getToken, fresh]);

    useEffect(() => {
        if (!linked || !session) return;
        manager.setOtherHalf((question) => isShownElsewhere(getToken(), question));
        return () => manager.setOtherHalf(null);
    }, [manager, linked, session, getToken]);

    useEffect(() => {
        if (!inApp || !enabled) return;
        return onAppCard((card) => {
            void sayAppRuns(getToken(), card.id);
            void manager.showHanded(card);
        });
    }, [inApp, enabled, manager, getToken]);

    const link = useCallback(() => {
        epoch.current++;
        setFailed(false);
        setLinking(true);
        void requestAppLink(getToken()).then((code) => {
            if (code) return openApp(code);
            setLinking(false);
            setFailed(true);
        });
    }, [getToken]);
    const unlink = useCallback(() => {
        setFailed(false);
        setLinking(false);
        setUndoing(true);
        void removeAppLink(getToken()).then((ok) => {
            setUndoing(false);
            setFailed(!ok);
            if (!ok) return;
            epoch.current++;
            setLinked(false);
            setLinkResult(null);
        });
    }, [getToken]);
    const closeLinkResult = useCallback(() => setLinkResult(null), []);

    return useMemo(
        () => ({
            linked,
            running: inApp || running,
            appSeen,
            linking,
            undoing,
            failed,
            look,
            link,
            unlink,
            linkResult,
            closeLinkResult,
        }),
        [
            linked,
            inApp,
            running,
            appSeen,
            linking,
            undoing,
            failed,
            look,
            link,
            unlink,
            linkResult,
            closeLinkResult,
        ]
    );
};
