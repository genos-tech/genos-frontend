import genosMark from "../../assets/genos-logo.png";
import { WEB_PART_PREFIX } from "./webPart";
import { surfaceOf } from "./webPartAddress";

const SCREENS = {
    "/workspace/notes": () => import("../notes/NoteHome"),
    "/workspace/tasks": () => import("../tasks/taskHome"),
    "/workspace/settings": () => import("../../components/layout/SettingsModal"),
};

/** A failure is met again, and shown, where the screen is drawn. */
const fetch = (load?: () => Promise<unknown>) => load?.().then(undefined, () => {});

/** For a view that the app keeps ready: which screen it will be sent to is not known yet. */
export const preloadWebPartScreens = (): Promise<unknown> =>
    Promise.all(Object.values(SCREENS).map(fetch));

/**
 * Starts to fetch the code of the screen a phone app page is for, while the app is still asked for
 * a token. A phone app page keeps nothing from the last time, so without this each file is asked
 * for only after the one before it has run (MIP-3743).
 */
export const preloadWebPartScreen = (pathname: string): void => {
    if (!pathname.startsWith(`${WEB_PART_PREFIX}/`)) return;
    // The mark of the waiting screen, so that it is there when that screen shows.
    new Image().src = genosMark;
    const surface = surfaceOf(pathname.slice(WEB_PART_PREFIX.length));
    fetch(SCREENS[surface as keyof typeof SCREENS]);
};
