import { firstSteps } from "../locales/en/firstSteps";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withFirstSteps = createSection("firstSteps", firstSteps);

/** For a parameter that takes the catalog with this section in it. */
export type FirstStepsMessages = Messages & { firstSteps: typeof firstSteps };
