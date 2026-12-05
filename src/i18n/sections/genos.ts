import { genos } from "../locales/en/genos";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withGenos = createSection("genos", genos);

/** For a parameter that takes the catalog with this section in it. */
export type GenosMessages = Messages & { genos: typeof genos };
