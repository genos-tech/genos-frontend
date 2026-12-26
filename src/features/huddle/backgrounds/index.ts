/**
 * The sample backgrounds (MIP-3956): our own drawings, served by Genos. Only their addresses are
 * here; a picture is fetched when it is chosen.
 */
import type { Picture } from "../prefs";
import colors from "./colors.json";
import hills from "./hills.svg?url&no-inline";
import shapes from "./shapes.svg?url&no-inline";
import shelves from "./shelves.svg?url&no-inline";
import windowPicture from "./window.svg?url&no-inline";

export const PICTURE_URLS: Record<Picture, string> = {
    shelves,
    window: windowPicture,
    hills,
    shapes,
};

/** The one color that stands for each in the list. */
export const PICTURE_COLORS: Record<Picture, string> = colors;
