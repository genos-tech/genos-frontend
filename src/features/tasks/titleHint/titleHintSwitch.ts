import { useSyncExternalStore } from "react";

import { runtimeConfigService } from "../../../services/runtimeConfig/runtimeConfigService";

const isTitleHintOn = (): boolean =>
    runtimeConfigService.getSnapshot().config.task_title_hint === true;

/**
 * The server's switch for the hint under the title of a new task (MIP-4098). While its runtime
 * config does not name it, the form is as it was and nothing is asked of the server (the route
 * would answer 404).
 */
export const useTitleHintOn = (): boolean =>
    useSyncExternalStore(runtimeConfigService.subscribe, isTitleHintOn);
