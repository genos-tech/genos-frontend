import { safety } from "../locales/en/safety";
import { createSection } from "./createSection";

/** Report and block: only the screens that show them carry the strings. */
export const withSafety = createSection("safety", safety);
