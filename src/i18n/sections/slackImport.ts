import { slackImportStrings } from "../locales/en/slackImport";
import { createSection } from "./createSection";

/** Added to `admin`: the Slack import screens are fetched when asked for. */
export const withSlackImport = createSection("admin", slackImportStrings);
