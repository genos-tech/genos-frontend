import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAskWhen } from "../../features/webPart/askWhen";
import { CoarseGroup, NotificationCategory } from "../../services/notifications/categories";
import {
    clearPresence,
    getNotificationPreferences,
    sendPresenceHeartbeat,
    updateNotificationPreferences,
} from "../../services/notifications/notificationApi";
import { NotificationManager } from "../../services/notifications/notificationManager";
import {
    startPresenceReporter,
    type PresenceReporter,
} from "../../services/notifications/presenceReporter";
import { initPushBridge } from "../../services/notifications/pushBridge";
import {
    ensurePushSubscription,
    hasPushSubscription,
    initPushClickNavigation,
} from "../../services/notifications/pushSubscription";
import {
    ActiveSurface,
    MutedTargetInput,
    MutedTargetType,
    NotificationIntent,
    NotificationPreference,
} from "../../services/notifications/types";
import { viewingSurfaceToken } from "../../services/notifications/viewingSurface";
import { UserProps } from "../../types/admin";
import { useLinkedApp, type LinkedAppState } from "./useLinkedApp";
import { NotificationPauseState, useNotificationPause } from "./useNotificationPause";
import { useTokenSession } from "./useTokenSession";

export type WebNotificationPermission = NotificationPermission | "unsupported";

const isNotificationsApiSupported = (): boolean =>
    typeof window !== "undefined" &&
    typeof Notification !== "undefined" &&
    window.isSecureContext === true;

const readPermission = (): WebNotificationPermission => {
    if (!isNotificationsApiSupported()) return "unsupported";
    return Notification.permission;
};

const PUSH_DEBOUNCE_MS = 300;

/** How long a Web Push subscription is trusted before it is re-asserted on
 *  the next tab-visible. Long enough that a user flicking between tabs costs
 *  nothing, short enough that a broken subscription is repaired within one
 *  sitting rather than at the next page load. */
const PUSH_REVALIDATE_MS = 30 * 60 * 1000;

/** Not registered is not "no push": see `hasPushSubscription`. */
const tellManager = async (manager: NotificationManager, active: boolean): Promise<void> => {
    if (active) manager.setPushActive(true);
    else manager.setPushActive((await hasPushSubscription()) ? null : false);
};

export interface NotificationsState extends NotificationPauseState {
    /** The link between a browser and the Mac app on the same computer. */
    linkedApp: LinkedAppState;
    manager: NotificationManager;
    preferences: NotificationPreference;
    permission: WebNotificationPermission;
    /** True when a Web Push subscription is active (OS notifications work
     *  while the app tab is hidden or closed). */
    pushActive: boolean;
    requestPermission: () => Promise<WebNotificationPermission>;
    setMasterEnabled: (value: boolean) => void;
    /** Toggle the independent EMAIL-channel master. */
    setEmailEnabled: (value: boolean) => void;
    /** Toggle an email category (SERVER vocabulary — see emailCategories.ts). */
    setEmailCategoryEnabled: (serverKey: string, value: boolean) => void;
    /** Toggle a coarse group master (e.g. all mentions). */
    setGroupEnabled: (group: CoarseGroup, value: boolean) => void;
    /** Toggle a fine sub-category (e.g. task-body mentions). */
    setSubCategoryEnabled: (category: NotificationCategory, value: boolean) => void;
    mute: (chatType: number, chatId: string, chatName?: string) => void;
    unmute: (chatType: number, chatId: string) => void;
    isMuted: (chatType: number, chatId: string) => boolean;
    /** Add/replace a per-object mute (thread / task / note). */
    muteTarget: (entry: MutedTargetInput) => void;
    /** `noteType` (1 personal / 2 task / 3 chat) is part of a NOTE target's
     *  identity — pass the same value that was muted or the entry won't be
     *  found. Ignored for other target types. */
    unmuteTarget: (
        targetType: MutedTargetType,
        targetId: string | number,
        noteType?: number
    ) => void;
    isTargetMutedByKey: (
        targetType: MutedTargetType,
        targetId: string | number,
        noteType?: number
    ) => boolean;
    setActiveSurface: (surface: ActiveSurface | null) => void;
    subscribeToasts: (listener: (intent: NotificationIntent) => void) => () => void;
}

/**
 * Constructs and owns a singleton `NotificationManager`. Hydrates prefs from
 * the backend on mount, owns the browser permission state, and pushes prefs
 * patches back to the server on a 300ms debounce.
 *
 * The returned `manager` is what wiring code (websocket router, active
 * surface trackers) should hold a reference to; the higher-level helpers
 * (`mute`, `setMasterEnabled`, ...) are convenience wrappers for UI.
 */
export const useNotifications = (
    myself: UserProps,
    accessToken: string | null,
    onOpenIntent?: (intent: NotificationIntent) => void
): NotificationsState => {
    const { getToken, sessionKey } = useTokenSession(accessToken);

    const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingPatchRef = useRef<Partial<NotificationPreference>>({});

    // The conversation on screen, and a handle on the heartbeat that
    // reports it. Refs rather than state: `setActiveSurface` runs from a
    // layout effect on every route/chat change, and re-rendering every
    // consumer of this hook for a value only the heartbeat reads would be
    // a needless render on each one.
    const viewingSurfaceRef = useRef<string>("");
    const teamIdRef = useRef("");
    teamIdRef.current = myself.teamId ?? "";
    const presenceRef = useRef<PresenceReporter | null>(null);

    // When the push subscription was last upserted server-side, so the
    // revalidation effect below can throttle itself.
    const lastEnsuredAtRef = useRef<number>(0);
    const revalidateFailedRef = useRef(false);

    const flushPush = useCallback(async () => {
        if (pushTimerRef.current) {
            clearTimeout(pushTimerRef.current);
            pushTimerRef.current = null;
        }
        const patch = pendingPatchRef.current;
        pendingPatchRef.current = {};
        if (Object.keys(patch).length === 0) return;
        await updateNotificationPreferences(getToken(), patch);
    }, [getToken]);

    // The manager is a singleton built once: it reads the user id and the
    // open-intent handler as they were on the first render (later changes
    // reach it through `setCurrentUserId` / `setOnOpenIntent` below).
    const initialUserIdRef = useRef(myself.userId);
    const initialOnOpenIntentRef = useRef(onOpenIntent);

    const manager = useMemo(() => {
        const m = new NotificationManager({
            currentUserId: initialUserIdRef.current || null,
            onPreferencesChange: (patch) => {
                pendingPatchRef.current = {
                    ...pendingPatchRef.current,
                    ...patch,
                };
                if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
                pushTimerRef.current = setTimeout(flushPush, PUSH_DEBOUNCE_MS);
            },
            onOpenIntent: initialOnOpenIntentRef.current,
        });
        return m;
    }, [flushPush]);

    // Keep the manager's currentUserId in sync as the user finishes auth.
    useEffect(() => {
        manager.setCurrentUserId(myself.userId || null);
    }, [manager, myself.userId]);

    // Keep the open-intent closure fresh — App.tsx rebuilds `openIntent`
    // when its dependencies (useCM/useTM/useUISM/...) change, and we want
    // the manager to use the latest version without throwing away its
    // dedupe map.
    useEffect(() => {
        manager.setOnOpenIntent(onOpenIntent);
    }, [manager, onOpenIntent]);

    const [preferences, setPreferences] = useState<NotificationPreference>(() =>
        manager.getPreferences()
    );
    const [permission, setPermission] = useState<WebNotificationPermission>(() =>
        readPermission()
    );
    const [pushActive, setPushActive] = useState(false);

    // Mirror manager prefs into React state so consumers re-render. Clone
    // the mutable collections so a later in-place manager update can't
    // mutate the snapshot React is holding (and a new reference triggers
    // the re-render).
    useEffect(() => {
        return manager.subscribePreferences((next) => {
            setPreferences({
                ...next,
                categorySettings: { ...next.categorySettings },
                mutedChats: [...next.mutedChats],
                mutedTargets: [...next.mutedTargets],
            });
        });
    }, [manager]);

    // Initial hydrate from backend once we have a token.
    useEffect(() => {
        let cancelled = false;
        if (!sessionKey || !myself.userId) return;
        (async () => {
            const prefs = await getNotificationPreferences(getToken());
            if (cancelled) return;
            manager.hydratePreferences(prefs);
        })();
        return () => {
            cancelled = true;
        };
    }, [manager, sessionKey, getToken, myself.userId]);

    // Subscribe to Web Push once permission is granted, and tell the
    // manager, which then leaves the card to the push. No-ops
    // when unsupported / VITE_VAPID_PUBLIC_KEY unset.
    useEffect(() => {
        if (!sessionKey || !myself.userId || permission !== "granted") return;
        let cancelled = false;
        (async () => {
            const active = await ensurePushSubscription(getToken());
            if (cancelled) return;
            lastEnsuredAtRef.current = Date.now();
            setPushActive(active);
            void tellManager(manager, active);
        })();
        return () => {
            cancelled = true;
        };
    }, [manager, sessionKey, getToken, myself.userId, permission]);

    // Re-assert the subscription when the user comes back to the tab.
    //
    // The effect above runs once per session / permission change, which for a
    // long-lived tab means once. But a subscription can stop working with no
    // event either side observes: the server PRUNES an endpoint the push
    // service rejects with 404/410, and a 403 (the push service refusing the
    // signature after a key rotation) is not pruned at all and simply fails
    // forever. In both cases `getSubscription()` here keeps returning a
    // perfectly healthy-looking subscription, so nothing detects it and the
    // device stays silent until someone reloads the page — days, for a laptop
    // tab left open. That is one half of "my phone gets reminders and my
    // laptop doesn't".
    //
    // `ensurePushSubscription` is an idempotent upsert (the server keys on
    // endpoint), so re-calling it restores a row the server no longer has —
    // the 404/410 prune, when the browser's own subscription is still good.
    //
    // It does NOT repair the 403, and it is worth being precise about that:
    // the endpoint is exactly what the push service is refusing, so re-sending
    // the same endpoint and keys re-creates a row that fails identically.
    // Fixing that one means breaking the endpoint's identity —
    // `subscription.unsubscribe()` then a fresh `subscribe()`, which today
    // happens only when `appServerKeyMatches` fails (i.e. once the frontend's
    // VITE_VAPID_PUBLIC_KEY has itself been rotated) — and nothing tells this
    // side a 403 happened. Until the server reports send failures back, a
    // key rotation without a frontend rotation is silent per-device death.
    //
    // Throttled and tied to becoming visible rather than run on an interval:
    // the only moment the repair is worth anything is when the user is about
    // to rely on it, and an interval in a background tab would be a POST an
    // hour for nothing.
    useEffect(() => {
        if (!sessionKey || !myself.userId || permission !== "granted") return;
        let cancelled = false;
        const onVisible = () => {
            if (document.visibilityState !== "visible") return;
            if (Date.now() - lastEnsuredAtRef.current < PUSH_REVALIDATE_MS) return;
            lastEnsuredAtRef.current = Date.now();
            void (async () => {
                const active = await ensurePushSubscription(getToken());
                // Same guard as the effect above: a permission change can re-run
                // this while a request is in flight, and the newer one's
                // answer must win.
                if (cancelled) return;
                revalidateFailedRef.current = !active;
                setPushActive(active);
                void tellManager(manager, active);
            })();
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            cancelled = true;
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [manager, sessionKey, getToken, myself.userId, permission]);

    // Waking a laptop runs the check above before the expired token is renewed, so it fails. Try
    // once more with the renewed one; only then, so a renewal otherwise sends nothing (MIP-2780).
    useEffect(() => {
        if (!accessToken || !revalidateFailedRef.current) return;
        revalidateFailedRef.current = false;
        void ensurePushSubscription(accessToken).then((active) => {
            setPushActive(active);
            void tellManager(manager, active);
        });
    }, [manager, accessToken]);

    // Route a push click (while a tab is open) to the deep-link target.
    useEffect(() => {
        initPushClickNavigation();
    }, []);

    // Let arriving pushes drive an inbox resync, and re-register the endpoint
    // when the browser rotates the subscription out from under us. Installed
    // once and never removed — a push that arrives with no listener bound is
    // a reminder nobody sees. See `pushBridge.ts`.
    useEffect(() => {
        initPushBridge(getToken);
    }, [getToken]);

    // "Genos is in use here": the server sends this device no push while it is, because the page
    // shows the message itself. The timing is in `presenceReporter.ts`.
    //
    // Leaving withdraws it instead of letting it expire: until it is gone the server stays quiet,
    // and a phone's page may be frozen before it could raise anything itself.
    // In a screen of the phone app, once it is drawn (MIP-3743).
    const present = useAskWhen("presence");
    useEffect(() => {
        if (!present || !sessionKey || !myself.userId) return;
        const reporter = startPresenceReporter({
            beat: (surface, teamId) => void sendPresenceHeartbeat(getToken(), surface, teamId),
            withdraw: () => clearPresence(getToken()),
            used: () => manager.dropSeen(),
            surface: viewingSurfaceRef.current,
            teamId: teamIdRef.current,
        });
        presenceRef.current = reporter;
        manager.setServerHoldsPush(reporter.serverHoldsPush);
        return () => {
            presenceRef.current = null;
            manager.setServerHoldsPush(() => false);
            reporter.stop();
        };
    }, [manager, sessionKey, getToken, myself.userId, present]);

    // It also says which team is open (MIP-4122).
    useEffect(() => presenceRef.current?.setTeam(myself.teamId ?? ""), [myself.teamId]);

    // Refresh permission state on tab focus in case the user changed it via
    // browser settings without a prompt.
    useEffect(() => {
        const onFocus = () => setPermission(readPermission());
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onFocus);
        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onFocus);
        };
    }, []);

    // Flush the debounced push on unmount so we don't lose a pending patch.
    useEffect(() => {
        return () => {
            void flushPush();
        };
    }, [flushPush]);

    const requestPermission = useCallback(async (): Promise<WebNotificationPermission> => {
        if (!isNotificationsApiSupported()) {
            setPermission("unsupported");
            return "unsupported";
        }
        const next = await Notification.requestPermission();
        setPermission(next);
        return next;
    }, []);

    const setMasterEnabled = useCallback(
        (value: boolean) => manager.setMasterEnabled(value),
        [manager]
    );
    const setEmailEnabled = useCallback(
        (value: boolean) => manager.setEmailEnabled(value),
        [manager]
    );
    const setEmailCategoryEnabled = useCallback(
        (serverKey: string, value: boolean) => manager.setEmailCategoryEnabled(serverKey, value),
        [manager]
    );
    const setGroupEnabled = useCallback(
        (group: CoarseGroup, value: boolean) => manager.setGroupEnabled(group, value),
        [manager]
    );
    const setSubCategoryEnabled = useCallback(
        (category: NotificationCategory, value: boolean) =>
            manager.setSubCategoryEnabled(category, value),
        [manager]
    );
    const mute = useCallback(
        (chatType: number, chatId: string, chatName?: string) =>
            manager.mute(chatType, chatId, chatName),
        [manager]
    );
    const unmute = useCallback(
        (chatType: number, chatId: string) => manager.unmute(chatType, chatId),
        [manager]
    );
    const isMuted = useCallback(
        (chatType: number, chatId: string) => manager.isMuted(chatType, chatId),
        [manager]
    );
    const muteTarget = useCallback(
        (entry: MutedTargetInput) => manager.muteTarget(entry),
        [manager]
    );
    const unmuteTarget = useCallback(
        (targetType: MutedTargetType, targetId: string | number, noteType?: number) =>
            manager.unmuteTarget(targetType, targetId, noteType),
        [manager]
    );
    const isTargetMutedByKey = useCallback(
        (targetType: MutedTargetType, targetId: string | number, noteType?: number) =>
            manager.isTargetMutedByKey(targetType, targetId, noteType),
        [manager]
    );
    // Two consumers of one value: the manager suppresses toasts locally,
    // and the presence heartbeat tells the server so it can skip the
    // activity-feed row too (`viewingSurface.ts`).
    //
    // Beating immediately on change — rather than letting the next 45s tick
    // carry it — is what keeps the server's picture honest while someone
    // clicks between chats. The old surface is retracted by the same beat
    // (the server remembers what this device last claimed), so a chat you
    // left stops suppressing its activities right away instead of for the
    // rest of the TTL.
    const setActiveSurface = useCallback(
        (surface: ActiveSurface | null) => {
            manager.setActiveSurface(surface);
            const token = viewingSurfaceToken(surface);
            if (token === viewingSurfaceRef.current) return;
            viewingSurfaceRef.current = token;
            presenceRef.current?.setSurface(token);
        },
        [manager]
    );
    const subscribeToasts = useCallback(
        (listener: (intent: NotificationIntent) => void) => manager.subscribeToasts(listener),
        [manager]
    );

    const linkedApp = useLinkedApp({
        manager,
        accessToken,
        getToken,
        session: sessionKey && myself.userId ? `${sessionKey}:${myself.userId}` : "",
        enabled: permission === "granted" && preferences.masterEnabled,
    });

    // Slack-style pause: reactive `isPausedNow`, the duration/schedule
    // actions, and the localStorage mirror + heartbeat-sync event.
    const pause = useNotificationPause(manager, myself);

    // One object while nothing in it changes: it is the value of a context at the app root, and a
    // new one on every App render makes React search the whole tree for its readers.
    return useMemo(
        () => ({
            manager,
            preferences,
            permission,
            pushActive,
            requestPermission,
            setMasterEnabled,
            setEmailEnabled,
            setEmailCategoryEnabled,
            setGroupEnabled,
            setSubCategoryEnabled,
            mute,
            unmute,
            isMuted,
            muteTarget,
            unmuteTarget,
            isTargetMutedByKey,
            setActiveSurface,
            subscribeToasts,
            linkedApp,
            ...pause,
        }),
        [
            manager,
            preferences,
            permission,
            pushActive,
            requestPermission,
            setMasterEnabled,
            setEmailEnabled,
            setEmailCategoryEnabled,
            setGroupEnabled,
            setSubCategoryEnabled,
            mute,
            unmute,
            isMuted,
            muteTarget,
            unmuteTarget,
            isTargetMutedByKey,
            setActiveSurface,
            subscribeToasts,
            linkedApp,
            pause,
        ]
    );
};
