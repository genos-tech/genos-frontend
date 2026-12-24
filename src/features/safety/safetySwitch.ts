import { useSyncExternalStore } from "react";

import { runtimeConfigService } from "../../services/runtimeConfig/runtimeConfigService";

/**
 * The server's one switch for report and block. While its runtime config does not name it, none of
 * the screens show anything and nothing is asked of the server (every route would answer 404).
 */
export const isSafetyOn = (): boolean =>
    runtimeConfigService.getSnapshot().config.report_and_block === true;

/** Reasons the team's managers do not answer: such a report always goes to Genos support. */
export const reasonsForSupport = (): readonly string[] =>
    runtimeConfigService.getSnapshot().config.report_reasons_to_support ?? [];

/** Re-renders only when the switch itself changes, not on every poll of the config. */
export const useSafetyOn = (): boolean =>
    useSyncExternalStore(runtimeConfigService.subscribe, isSafetyOn);
