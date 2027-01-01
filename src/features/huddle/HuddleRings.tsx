/**
 * The cards of the huddles that ring or were missed (MIP-3895), over every page, with their sound
 * and the computer's notification. Fetched when there is something to say (`HuddleHost`).
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import { Box, Button, IconButton, Sheet } from "@mui/joy";
import { createPortal } from "react-dom";

import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { resolveDisplayName } from "../../components/ui/avatars/avatarContextHelpers";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { channelService } from "../../services/channel/channelService";
import { useNotificationsContext } from "../../services/notifications/notificationsContextState";
import {
    OTHER_TEAM_CHAT_NEWS_EVENT,
    type OtherTeamChatNews,
} from "../../services/notifications/otherTeam";
import type { NotificationIntent } from "../../services/notifications/types";
import { isWindowInUse } from "../../services/notifications/windowInUse";
import { focusRing, g, type } from "../../theme/tokens";
import { chatTypeCodeToSlug } from "../../utils/entityHref";
import { useCallState } from "./callStore";
import { joinHuddle } from "./huddle";
import { HuddleFace } from "./HuddleFace";
import { useLineHost } from "./lineBesideDialogs";
import { liveHuddleIn, useHuddlesOn } from "./liveHuddles";
import { isStoppedByPlan } from "./needsPlan";
import { CALL_HEADER_HEIGHT_VAR } from "./publishedHeight";
import { closeRing, dismissRing, joinAsked, Ring, RING_MS, useRings } from "./ringing";
import { startRinging } from "./ringSound";
import { useOtherTeamOfRing } from "./useOtherTeamOfRing";

/** Over the call line (13400), under toasts (13500). */
export const HUDDLE_RINGS_Z_INDEX = 13450;
const MAX_CARDS = 3;
const DIRECT = 1;
/** The server's card of a ring can be here a little before the page hears of the ring. */
const HANDED_BEFORE_MS = 2_000;

const chatTitle = (channelId: string) =>
    channelService.getSnapshot().channels.get(channelId)?.title ?? "";

/** The ringing push card asks to stay; once the ringing is over it goes. The "missed" card that
 *  may already have taken its place does not ask to stay, and is left. */
const closeRingingNotice = (huddleId: string) => {
    void navigator.serviceWorker
        ?.getRegistration()
        .then((registration) => registration?.getNotifications({ tag: `huddle:${huddleId}` }))
        .then((cards) => {
            for (const card of cards ?? []) if (card.requireInteraction) card.close();
        })
        .catch(() => {});
};

/** A huddle that started outside a direct message: told once, quietly. */
const Started = ({ ring }: { ring: Ring }) => {
    const words = useTranslation(withHuddle).t.huddle;
    const manager = useNotificationsContext()?.manager;
    const name = useResolvedUserName(ring.callerId, words.people.someone);
    useEffect(() => {
        const { channelId } = ring;
        const intent = (chatName: string, who = name) => ({
            id: `huddle:${ring.huddleId}`,
            category: "huddle_start" as const,
            title: fmt(words.ring.started, { name: who }),
            body: chatName,
            source: { chatType: ring.channelKind, chatId: channelId },
            senderId: ring.callerId,
        });
        if (channelService.getSnapshot().channels.has(channelId)) {
            manager?.notify(intent(chatTitle(channelId)));
        } else {
            // A chat of another team: the message names it and the team, and opens there. Who
            // started it may be in that team only, so the name is looked up after the chat's read.
            const detail: OtherTeamChatNews = {
                channelId,
                intent: (chatName) =>
                    intent(
                        chatName,
                        resolveDisplayName(ring.callerId, name, undefined, undefined)
                    ),
            };
            window.dispatchEvent(new CustomEvent(OTHER_TEAM_CHAT_NEWS_EVENT, { detail }));
        }
        closeRing(ring.huddleId);
    }, [manager, name, ring, words]);
    return null;
};

const Card = ({ ring, accessToken }: { ring: Ring; accessToken: string | null }) => {
    const words = useTranslation(withHuddle).t.huddle;
    const manager = useNotificationsContext()?.manager;
    const name = useResolvedUserName(ring.callerId, words.people.someone);
    const isRinging = ring.state === "ringing";
    // A quiet call shows, and can be joined, without asking for attention.
    const isLoud = isRinging && !ring.quiet;
    // Outside a direct message the card, and the call, carry the chat's name. A chat of another
    // team is not listed here: it is read, and the card names its team too (MIP-4281).
    const elsewhere = useOtherTeamOfRing(ring.channelId, ring.channelKind !== DIRECT, accessToken);
    const isReading = elsewhere === undefined;
    const isElsewhere = !!elsewhere;
    const chat =
        ring.channelKind === DIRECT ? "" : (elsewhere?.chatName ?? chatTitle(ring.channelId));

    // The computer's own notification, when Genos is not what the person looks at. The manager
    // holds back a muted chat, paused notifications and a switched-off category, and leaves the
    // card to the push where one comes.
    const told = useRef(false);
    const rang = useRef(false);
    const isMissed = ring.state === "missed" && !ring.live;
    useEffect(() => {
        // The message names the chat: it waits for the name.
        if (!manager || isReading) return;
        // Of another team, it goes the way that names the team and opens the chat there.
        const tell = (intent: NotificationIntent) => {
            if (!isElsewhere) {
                manager.notify(intent);
                return;
            }
            const detail: OtherTeamChatNews = {
                channelId: ring.channelId,
                intent: () => intent,
            };
            window.dispatchEvent(new CustomEvent(OTHER_TEAM_CHAT_NEWS_EVENT, { detail }));
        };
        // A second ring in the same huddle is news. The push is named after the huddle alone.
        const id = `huddle:${ring.huddleId}${ring.ringId ? `:${ring.ringId}` : ""}`;
        const event = {
            category: "huddle_ring" as const,
            pushKey: ring.huddleId,
            source: { chatType: ring.channelKind, chatId: ring.channelId },
            senderId: ring.callerId,
            url: `/workspace/chat/${chatTypeCodeToSlug(ring.channelKind)}/${ring.channelId}`,
        };
        if (isLoud) {
            rang.current = true;
            if (told.current || isWindowInUse()) return;
            told.current = true;
            const title = fmt(words.ring.calling, { name });
            const since = ring.until - RING_MS - HANDED_BEFORE_MS;
            tell({ ...event, id, since, title, body: chat });
        } else if (isMissed && rang.current) {
            rang.current = false;
            // In a browser it is a push that takes the ringing card's place. The Mac app has none.
            if (!window.genosDesktop || isWindowInUse()) return;
            const title = fmt(words.ring.missedFrom, { name });
            const since = Date.now();
            tell({
                ...event,
                id: `${id}:missed`,
                since,
                cardTag: id,
                title,
                body: chat,
            });
        }
    }, [chat, isElsewhere, isLoud, isMissed, isReading, manager, name, ring, words]);

    useEffect(() => {
        if (!isRinging) return undefined;
        return () => closeRingingNotice(ring.huddleId);
    }, [isRinging, ring.huddleId]);

    const join = () => {
        // A missed notice is done for good; a ringing one ends by my being in the call.
        // It stays when my plan does not let me call back.
        if (ring.state !== "missed" || ring.live) closeRing(ring.huddleId);
        else if (!isStoppedByPlan(ring.channelId)) dismissRing(ring.huddleId, accessToken);
        void joinHuddle(ring.channelId, chat || name);
    };

    return (
        <Sheet
            data-testid={`huddle-ring-${ring.state}`}
            sx={{
                pointerEvents: "auto",
                boxSizing: "border-box",
                width: "100%",
                p: 1.5,
                borderRadius: g.radius.lg,
                border: `1px solid ${isLoud ? g.accent.solid : g.border.default}`,
                background: g.surface.raised,
                boxShadow: g.shadow.lg,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <Box sx={{ p: "5px", display: "flex" }}>
                    <HuddleFace size="lg" speaking={isLoud} userId={ring.callerId} />
                </Box>
                <Box role={isLoud ? "alert" : "status"} sx={{ flex: 1, minWidth: 0 }}>
                    <Box
                        sx={{
                            ...type("body-md"),
                            fontWeight: 600,
                            color: g.text.primary,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        <bdi>{name}</bdi>
                    </Box>
                    <Box sx={{ ...type("body-sm"), color: g.text.secondary }}>
                        {!isRinging
                            ? words.ring.missed
                            : chat
                              ? fmt(words.ring.isCallingInto, { chat })
                              : words.ring.isCalling}
                    </Box>
                    {elsewhere?.teamName && (
                        <Box sx={{ ...type("body-xs"), color: g.text.tertiary }}>
                            <bdi>{elsewhere.teamName}</bdi>
                        </Box>
                    )}
                </Box>
                {!isRinging && (
                    <IconButton
                        aria-label={words.ring.close}
                        size="sm"
                        variant="plain"
                        sx={{
                            alignSelf: "flex-start",
                            "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 },
                        }}
                        onClick={() => dismissRing(ring.huddleId, accessToken)}
                    >
                        <CloseRoundedIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                )}
            </Box>
            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 1 }}>
                {isRinging && (
                    <Button
                        color="neutral"
                        size="sm"
                        sx={{ "@media (pointer: coarse)": { minHeight: 44, flex: 1 } }}
                        variant="outlined"
                        onClick={() => dismissRing(ring.huddleId, accessToken)}
                    >
                        {words.ring.notNow}
                    </Button>
                )}
                <Button
                    size="sm"
                    startDecorator={<HeadsetMicRoundedIcon sx={{ fontSize: 18 }} />}
                    sx={{
                        background: g.success.solid,
                        color: g.success.solidFg,
                        "&:hover, &:active": {
                            background: g.success.solid,
                            filter: "brightness(0.94)",
                        },
                        "&:focus-visible": focusRing,
                        "@media (pointer: coarse)": { minHeight: 44, flex: 1 },
                    }}
                    onClick={join}
                >
                    {ring.live ? words.ring.join : words.ring.callBack}
                </Button>
            </Box>
        </Sheet>
    );
};

/** One ring at a time, for the newest one; none for who asked not to be disturbed. */
const useRingSound = (ringing: Ring | undefined) => {
    const manager = useNotificationsContext()?.manager;
    const inCall = useCallState((s) => s.call !== null || s.joining !== null);
    const huddleId = ringing?.huddleId;
    const channelId = ringing?.channelId;
    const channelKind = ringing?.channelKind ?? DIRECT;
    const until = ringing?.until ?? 0;
    useEffect(() => {
        if (!huddleId || !channelId || !manager || inCall) return undefined;
        const isQuiet =
            manager.isMuted(channelKind, channelId) ||
            manager.getIsSnoozedNow() ||
            !manager.isCategoryEnabled("huddle_ring");
        return isQuiet ? undefined : startRinging(until - Date.now());
    }, [huddleId, channelId, channelKind, until, manager, inCall]);
};

/** How long a "Join" waits for the name of the call, on a page that has only just opened. */
const NAME_WAIT_STEP_MS = 500;
const NAME_WAIT_STEPS = 8;

/** "Join" was tapped in a notification. Only a huddle that still runs: never a new one. */
const JoinFromNotice = ({ channelId }: { channelId: string }) => {
    const words = useTranslation(withHuddle).t.huddle;
    const huddle = liveHuddleIn(channelId);
    const someone = words.people.someone;
    const name = useResolvedUserName(huddle?.participants[0]?.userId, someone);
    const [steps, setSteps] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => setSteps((n) => n + 1), NAME_WAIT_STEP_MS);
        return () => clearInterval(timer);
    }, []);
    useEffect(() => {
        if (!huddle) {
            joinAsked();
            return;
        }
        // The call keeps the name it is joined with: the person's, or the chat's.
        const isDirect = huddle.channelKind === DIRECT;
        const title = isDirect ? (name === someone ? "" : name) : chatTitle(channelId);
        if (!title && steps < NAME_WAIT_STEPS) return;
        joinAsked();
        closeRing(huddle.huddleId);
        void joinHuddle(channelId, title || name);
    }, [channelId, huddle, name, someone, steps]);
    return null;
};

/**
 * How far down the chat's header reaches where the page shows one with a headset, so that the
 * cards stand under it and not on its headset or "Join". Looked at again while cards show: pages
 * change under them.
 */
const useBelowHeadset = (isShown: boolean): number => {
    const [below, setBelow] = useState(0);
    useEffect(() => {
        if (!isShown) return undefined;
        const measure = () => {
            const headsets = document.querySelectorAll<HTMLElement>("[data-huddle-headset]");
            const bottoms = Array.from(headsets, (headset) => {
                // Under the call window it is out of reach, whatever stands over it.
                if (headset.closest("[inert]")) return 0;
                const { width, top, bottom } = headset.getBoundingClientRect();
                return width && top < window.innerHeight / 3 ? Math.round(bottom) + 8 : 0;
            });
            setBelow(Math.max(0, ...bottoms));
        };
        measure();
        const timer = setInterval(measure, 500);
        return () => clearInterval(timer);
    }, [isShown]);
    return below;
};

export const HuddleRings = ({ accessToken }: { accessToken: string | null }) => {
    const words = useTranslation(withHuddle).t.huddle;
    const { rings, join } = useRings();
    const on = useHuddlesOn();
    const host = useLineHost();
    const cards = rings.filter((ring) => ring.state !== "started");
    useRingSound(cards.find((ring) => ring.state === "ringing" && !ring.quiet));
    const below = useBelowHeadset(cards.length > 0);

    return (
        <>
            {on && join && <JoinFromNotice channelId={join.channelId} />}
            {rings
                .filter((ring) => ring.state === "started")
                .map((ring) => (
                    <Started key={ring.huddleId} ring={ring} />
                ))}
            {cards.length > 0 &&
                createPortal(
                    <Box
                        aria-label={words.ring.region}
                        component="section"
                        style={{ "--huddle-below": `${below}px` } as CSSProperties}
                        sx={{
                            position: "fixed",
                            // Below the call line, the call window's header, the Mac app's
                            // window strip and the chat's own header.
                            top: `max(calc(var(--app-top-inset, 0px) + var(${CALL_HEADER_HEIGHT_VAR}, 0px) + 8px), var(--huddle-below, 0px))`,
                            insetInlineEnd: { xs: 8, sm: 16 },
                            insetInlineStart: { xs: 8, sm: "auto" },
                            width: { sm: 340 },
                            zIndex: HUDDLE_RINGS_Z_INDEX,
                            display: "flex",
                            flexDirection: "column",
                            gap: 1,
                            // A dialog shuts off clicks on the body; the cards take their own.
                            pointerEvents: "none",
                        }}
                    >
                        {cards.slice(0, MAX_CARDS).map((ring) => (
                            <Card
                                key={`${ring.huddleId}:${ring.ringId ?? ""}`}
                                accessToken={accessToken}
                                ring={ring}
                            />
                        ))}
                    </Box>,
                    host
                )}
        </>
    );
};
