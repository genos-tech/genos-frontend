import { demoPage } from "../locales/en/demoPage";
import type { Messages } from "../types";
import { createSection } from "./createSection";

export const withDemoPage = createSection("demoPage", demoPage);

/** For a parameter that takes the catalog with this section in it. */
export type DemoPageMessages = Messages & { demoPage: typeof demoPage };
