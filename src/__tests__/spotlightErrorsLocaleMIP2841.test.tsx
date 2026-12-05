import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { useSpotlight } from "../features/spotlight/useSpotlight";
import { getMessages, loadLocale } from "../i18n";

// The service answers null on any failure. Mocked so that the test does not wait on a real
// request, whose time depends on the machine and on VITE_API_BASE_URL (MIP-2891).
vi.mock("../services/agentApi", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    fetchAgentSessionDetail: vi.fn(async () => null),
}));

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
        act(() => {
            view.result.current.resumeSession("missing");
        });
        const japanese = getMessages("ja").spotlight.history.loadFailed;
        expect(japanese).not.toBe(getMessages("en").spotlight.history.loadFailed);
        await waitFor(() => expect(view.result.current.resumeError).toBe(japanese));
    });
});
