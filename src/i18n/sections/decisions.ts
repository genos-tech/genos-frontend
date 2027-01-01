import { decisions } from "../locales/en/decisions";
import { createSection } from "./createSection";

/** The Decisions list on the Notes page: only that page's chunk carries the strings. */
export const withDecisions = createSection("decisions", decisions);
