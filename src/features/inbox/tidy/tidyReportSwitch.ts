import { useSyncExternalStore } from "react";

import { runtimeConfigService } from "../../../services/runtimeConfig/runtimeConfigService";

/**
 * The server's switch for the weekly tidy report (MIP-4097). While its runtime config does not name
 * it, a card draws no "Not the same" and no "Look deeper" (the route would answer 404). The report
 * itself and its place on the Schedules page come from the server, which offers neither while off.
 */
export const isTidyReportOn = (): boolean =>
    runtimeConfigService.getSnapshot().config.tidy_report === true;

/** Re-renders only when the switch itself changes, not on every poll of the config. */
export const useTidyReportOn = (): boolean =>
    useSyncExternalStore(runtimeConfigService.subscribe, isTidyReportOn);
