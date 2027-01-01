/**
 * A clicked notification opens its page in the team it is about (MIP-4157). The server says the
 * team with the push, and it comes here in the address: `?team=<id>`, written by the service worker
 * (`public/sw.js`), or by the server for the Mac app. `useOpenInTeam` changes the team.
 */
import { inAppWebMode } from "../../features/webPart/webPart";

const TEAM = "team";

/** Cancelled by the one that opens it. */
export const OPEN_IN_TEAM_EVENT = "genos:open-in-team";

export interface TeamPage {
    teamId: string;
    /** Without the team. */
    path: string;
    /** Never load the page again: a call runs in it. */
    inPlace?: boolean;
}

/** The team in an address of the app, or null. */
export const teamPageOf = (path: string): TeamPage | null => {
    const url = new URL(path, window.location.origin);
    const teamId = url.searchParams.get(TEAM);
    if (!teamId || !url.pathname.startsWith("/workspace")) return null;
    url.searchParams.delete(TEAM);
    return { teamId, path: url.pathname + url.search + url.hash };
};

/** Whether the page took it: a page that is not signed in, or not the workspace, does not. */
export const offerTeamPage = (page: TeamPage): boolean =>
    !window.dispatchEvent(
        new CustomEvent<TeamPage>(OPEN_IN_TEAM_EVENT, { cancelable: true, detail: page })
    );

let loadedWith: TeamPage | null = null;

/** Takes the team off the address this page was loaded with, before the router reads it. */
export const noteTeamOfLoad = (): void => {
    // A screen of the phone app has its own `?team=`.
    if (inAppWebMode()) return;
    const { pathname, search, hash } = window.location;
    loadedWith = teamPageOf(pathname + search + hash);
    if (loadedWith) window.history.replaceState(window.history.state, "", loadedWith.path);
};

/** Once per page. */
export const takeTeamOfLoad = (): TeamPage | null => {
    const taken = loadedWith;
    loadedWith = null;
    return taken;
};
