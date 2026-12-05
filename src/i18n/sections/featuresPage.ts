import { featuresPage } from "../locales/en/featuresPage";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withFeaturesPage = createSection("featuresPage", featuresPage);

/** For a parameter that takes the catalog with this section in it. */
export type FeaturesPageMessages = Messages & { featuresPage: typeof featuresPage };
