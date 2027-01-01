/**
 * A tap on a huddle's notification (MIP-3895), passed on by the service worker (`public/sw.js`).
 * The app is not loaded again: a call that runs would be cut.
 */
import { requestAppNavigate } from "../../services/appNavigate";
import { channelService } from "../../services/channel/channelService";
import { offerTeamPage, teamPageOf } from "../../services/notifications/openInTeam";
import { huddleSession, refreshLiveHuddles } from "./liveHuddles";
import { askToJoin, dismissRing } from "./ringing";

/** Where the service worker leaves a "Join" for a page it has yet to open. Only code of this site
 *  can write there, so no link can put a person into a call. */
const JOIN_CACHE = "huddle-join";
const JOIN_KEY = "/__huddle-join";
/** Older than this, the person has moved on. */
const JOIN_STALE_MS = 60_000;
/** How often a "Join" looks whether the app is in the huddle's team by now, and how many times. */
const TEAM_STEP_MS = 500;
const TEAM_STEPS = 40;

type Tap = { type?: string; action?: string; channelId?: string; huddleId?: string; url?: string };

/** In the huddle's team, or its chat is listed here (a direct chat is in every team both are on). */
const isHere = (teamId: string, channelId: string | undefined): boolean =>
    localStorage.getItem("teamId") === teamId ||
    (!!channelId && channelService.getSnapshot().channels.has(channelId));

/**
 * Joins once the app is in the huddle's team (MIP-4172): the change of team is under way, and the
 * team's huddles are read after it. A person who is no longer on that team joins nothing.
 */
const joinIn = async (channelId: string, teamId: string | null | undefined): Promise<void> => {
    if (!teamId || isHere(teamId, channelId)) return askToJoin(channelId);
    for (let step = 0; step < TEAM_STEPS; step++) {
        await new Promise((resolve) => setTimeout(resolve, TEAM_STEP_MS));
        if (isHere(teamId, channelId)) {
            await refreshLiveHuddles();
            return askToJoin(channelId);
        }
    }
};

const onTap = ({ action, channelId, huddleId, url }: Tap) => {
    if (action === "dismiss") {
        if (huddleId) dismissRing(huddleId, huddleSession()?.accessToken ?? null);
        return;
    }
    let teamId: string | null = null;
    // `requestAppNavigate` takes in-app paths only.
    if (url) {
        const { pathname, search } = new URL(url, window.location.origin);
        const page = teamPageOf(pathname + search);
        teamId = page?.teamId ?? null;
        const path = page?.path ?? pathname + search;
        // Another team's: `useOpenInTeam` changes the team without loading the page again.
        if (
            !page ||
            isHere(page.teamId, channelId) ||
            !offerTeamPage({ ...page, inPlace: true })
        ) {
            requestAppNavigate(path);
        }
    }
    if (action === "join" && channelId) void joinIn(channelId, teamId);
};

/** The "Join" that opened this page, read once. */
const takeKeptJoin = async (): Promise<void> => {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(JOIN_CACHE);
    const kept = await cache.match(JOIN_KEY);
    if (!kept) return;
    await cache.delete(JOIN_KEY);
    const { channelId, team, at } = (await kept.json()) as {
        channelId?: string;
        team?: string;
        at?: number;
    };
    if (channelId && at && Date.now() - at < JOIN_STALE_MS) await joinIn(channelId, team);
};

export const listenForNoticeTaps = (): (() => void) => {
    const onMessage = (event: MessageEvent<Tap>) => {
        if (event.data?.type === "huddle-notice") onTap(event.data);
    };
    const worker = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    worker?.addEventListener("message", onMessage);
    void takeKeptJoin().catch(() => {});
    return () => worker?.removeEventListener("message", onMessage);
};
