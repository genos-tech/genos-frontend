import { history } from "../locales/en/history";
import { createSection } from "./createSection";

/** The History dialog's strings: it is fetched when asked for, and they go with it. */
export const withHistory = createSection("history", history);
