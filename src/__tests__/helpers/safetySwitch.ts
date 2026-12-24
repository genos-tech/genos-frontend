import { vi } from "vitest";

import { runtimeConfigService } from "../../services/runtimeConfig/runtimeConfigService";

/** What the server's runtime config says about report and block, for one test. */
export const setSafetySwitch = (on: boolean) => {
    const { config } = runtimeConfigService.getSnapshot();
    const snapshot = {
        isLoaded: true,
        config: on
            ? {
                  ...config,
                  report_and_block: true,
                  report_reasons_to_support: ["hate", "sexual"],
              }
            : { ...config, report_and_block: undefined, report_reasons_to_support: undefined },
    };
    vi.spyOn(runtimeConfigService, "getSnapshot").mockReturnValue(snapshot);
};
