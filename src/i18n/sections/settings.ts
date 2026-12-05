import { settings } from "../locales/en/settings";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withSettings = createSection("settings", settings);

/** For a parameter that takes the catalog with this section in it. */
export type SettingsMessages = Messages & { settings: typeof settings };
