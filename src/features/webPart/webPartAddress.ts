import { WEB_PART_PREFIX, type WebPartView } from "./webPart";

/** Leaving and deleting for the person themselves, which needs no team (`AccountPage`). */
export const ACCOUNT_PAGE = "/workspace/account";

/** The parts of the workspace a screen of the phone app may open. */
const SURFACES = [
    "/workspace/notes",
    "/workspace/tasks",
    "/workspace/settings",
    ACCOUNT_PAGE,
] as const;

/** Which of them an address belongs to; null for any other page. */
export const surfaceOf = (pathname: string): string | null =>
    SURFACES.find((one) => pathname === one || pathname.startsWith(`${one}/`)) ?? null;

const viewOf = (page: string): WebPartView => {
    if (surfaceOf(page) !== "/workspace/tasks" || /\/(task|milestone)\//.test(page))
        return "screen";
    return page.includes("/project/") ? "project" : "dashboard";
};

export type WebPartAddress = {
    /** The page to go on to, without what was only meant for the entry. */
    address: string;
    /** The team the app is in; null leaves the choice to the page. */
    team: string | null;
    view: WebPartView;
    /** The app draws the page's title and actions in its own bar (`bar=1`). */
    appBar?: true;
};

/**
 * `/app/workspace/notes/my/12?team=<id>&lang=ja` → the note 12 in that team.
 * `/app/workspace/tasks/project/1/task/2?team=<id>&view=description` → its description alone.
 * `/app/workspace/tasks/project/1?team=<id>&view=board` → the project's board.
 * `/app/workspace/tasks/project/1?team=<id>&view=setup` → its tags, statuses and fields.
 * `/app/workspace/tasks?team=<id>&view=today` → that tab of the dashboard.
 */
export const readWebPartAddress = (
    pathname: string,
    search: string,
    hash: string
): WebPartAddress | null => {
    if (!pathname.startsWith(`${WEB_PART_PREFIX}/`)) return null;
    const page = pathname.slice(WEB_PART_PREFIX.length);
    if (!surfaceOf(page)) return null;
    const query = new URLSearchParams(search);
    const team = query.get("team");
    const wanted = query.get("view");
    const own = wanted === "description" || wanted === "board" || wanted === "setup";
    const view: WebPartView = own ? wanted : viewOf(page);
    // Any other `view` is the page's own: a tab of the dashboard.
    const appBar = query.get("bar") === "1";
    // `kept` numbers the visit of a view that the app keeps (`KeptPage`).
    const forEntry = ["team", "lang", "bar", "kept", ...(own ? ["view"] : [])];
    for (const name of forEntry) query.delete(name);
    const rest = query.toString();
    const address = page + (rest ? `?${rest}` : "") + hash;
    return { address, team, view, ...(appBar && { appBar }) };
};
