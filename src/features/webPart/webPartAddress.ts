import { WEB_PART_PREFIX, type WebPartView } from "./webPart";

/** The parts of the workspace a screen of the phone app may open. */
const SURFACES = ["/workspace/notes", "/workspace/tasks"] as const;

/** Which of them an address belongs to; null for any other page. */
export const surfaceOf = (pathname: string): string | null =>
    SURFACES.find((one) => pathname === one || pathname.startsWith(`${one}/`)) ?? null;

export type WebPartAddress = {
    /** The page to go on to, without what was only meant for the entry. */
    address: string;
    /** The team the app is in; null leaves the choice to the page. */
    team: string | null;
    view: WebPartView;
};

/**
 * `/app/workspace/notes/my/12?team=<id>&lang=ja` → the note 12 in that team.
 * `/app/workspace/tasks/project/1/task/2?team=<id>&view=description` → its description alone.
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
    const view: WebPartView = query.get("view") === "description" ? "description" : "screen";
    for (const own of ["team", "view", "lang"]) query.delete(own);
    const rest = query.toString();
    return { address: page + (rest ? `?${rest}` : "") + hash, team, view };
};
