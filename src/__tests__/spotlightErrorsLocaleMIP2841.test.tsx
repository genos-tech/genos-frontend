import { act, renderHook } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";

import { useSpotlight } from "../features/spotlight/useSpotlight";
import { getMessages, loadLocale } from "../i18n";

// App calls the hook above its I18nProvider, so none is mounted here either.
describe("Spotlight's own error messages follow the language (MIP-2841)", () => {
    beforeAll(async () => {
        localStorage.setItem("genos-locale", "ja");
        await loadLocale("ja");
    });

    it("says the history could not be loaded in Japanese", async () => {
        const view = renderHook(() =>
            useSpotlight({ accessToken: "x", teamId: "team", notificationManager: null as never })
        );
        await act(async () => {
            await view.result.current.resumeSession("missing");
        });
        const japanese = getMessages("ja").spotlight.history.loadFailed;
        expect(japanese).not.toBe(getMessages("en").spotlight.history.loadFailed);
        expect(view.result.current.resumeError).toBe(japanese);
    });
});
