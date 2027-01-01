import { useSyncExternalStore } from "react";

import { runtimeConfigService } from "../../../services/runtimeConfig/runtimeConfigService";

/**
 * The server's switch for repeating project tasks (MIP-4106). While its runtime config does not
 * name it, no screen shows anything of them and nothing is asked of the server (the route would
 * answer 404).
 */
export const areTaskRepeatsOn = (): boolean =>
    runtimeConfigService.getSnapshot().config.task_repeats === true;

/** Re-renders only when the switch itself changes, not on every poll of the config. */
export const useTaskRepeatsOn = (): boolean =>
    useSyncExternalStore(runtimeConfigService.subscribe, areTaskRepeatsOn);
