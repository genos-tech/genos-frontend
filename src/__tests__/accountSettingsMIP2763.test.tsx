// MIP-2763: the approved device settings follow the account.
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { onPreferenceSynced, pushPreference } from "../hooks/common/syncedPreferences";
import { SyncedPreferencesBridge } from "../hooks/common/SyncedPreferencesBridge";
import { useReportUiLanguage } from "../hooks/common/useReportUiLanguage";
import { UiSettingsProvider } from "../hooks/common/useUiSettings";

const get = vi.fn();
const patch = vi.fn();
const setLocale = vi.fn();
let locale = "en";

vi.mock("../services/api", () => ({
    authApi: (token: string | null) => (token ? { get, patch } : null),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../i18n", () => ({ useTranslation: () => ({ locale, setLocale }) }));

const COLUMNS = "genos.taskTable.columnPrefs.v1";
const SORT = "genos.taskTable.sortTiers.v2";
const ACCENT = "genos-color-theme";
const AI = "genos-spotlight-preferences:v1";

const account = (ui_settings: Record<string, unknown>) =>
    get.mockResolvedValue({ data: { ui_settings } });
const mount = () =>
    render(
        <UiSettingsProvider>
            <SyncedPreferencesBridge />
        </UiSettingsProvider>
    );
const sent = () => patch.mock.calls.map((c) => c[1]);

beforeEach(() => {
    localStorage.clear();
    get.mockReset();
    patch.mockReset().mockResolvedValue({});
    setLocale.mockReset();
    locale = "en";
});

describe("account settings", () => {
    it("copies up what only this device has, but not shipped defaults", async () => {
        localStorage.setItem(COLUMNS, '{"fields":["title","status"],"visibility":{"pr":true}}');
        localStorage.setItem(SORT, '[{"field":"dueDate","direction":"asc"}]');
        localStorage.setItem(ACCENT, "teal");
        localStorage.setItem(AI, '{"aiAnswers":true}');
        account({});
        mount();
        await waitFor(() => expect(patch).toHaveBeenCalledTimes(4));
        expect(sent()).toEqual([
            { taskTableColumnOrder: ["title", "status"] },
            { taskTableColumnVisibility: { pr: true } },
            { taskTableSortTiers: [{ field: "dueDate", direction: "asc" }] },
            { accentColor: "teal" },
        ]);
    });

    it("lets the account win and tells the in-memory copies", async () => {
        localStorage.setItem(ACCENT, "teal");
        const listener = vi.fn();
        const off = onPreferenceSynced(ACCENT, listener);
        account({ accentColor: "rose", spotlightAiAnswers: false });
        mount();
        await waitFor(() => expect(listener).toHaveBeenCalled());
        expect(localStorage.getItem(ACCENT)).toBe("rose");
        expect(localStorage.getItem(AI)).toBe('{"aiAnswers":false}');
        expect(patch).not.toHaveBeenCalled();
        off();
    });

    it("copies nothing up when the server did not answer", async () => {
        localStorage.setItem(ACCENT, "teal");
        get.mockRejectedValue(new Error("offline"));
        mount();
        await act(async () => {});
        expect(patch).not.toHaveBeenCalled();
    });

    it("resends a change the server never got instead of taking the old value", async () => {
        account({ accentColor: "rose" });
        patch.mockRejectedValue(new Error("offline"));
        const first = mount();
        await waitFor(() => expect(localStorage.getItem(ACCENT)).toBe("rose"));
        localStorage.setItem(ACCENT, "teal");
        await act(async () => pushPreference(ACCENT));
        first.unmount();

        patch.mockReset().mockResolvedValue({});
        mount();
        await waitFor(() => expect(sent()).toEqual([{ accentColor: "teal" }]));
        expect(localStorage.getItem(ACCENT)).toBe("teal");
    });
});

describe("a refused write", () => {
    it.each([
        [401, true],
        [400, false],
    ])("after a %i, resends: %s", async (status, resends) => {
        account({ accentColor: "rose" });
        patch.mockRejectedValue({ response: { status } });
        const first = mount();
        await waitFor(() => expect(localStorage.getItem(ACCENT)).toBe("rose"));
        localStorage.setItem(ACCENT, "teal");
        await act(async () => pushPreference(ACCENT));
        first.unmount();

        patch.mockReset().mockResolvedValue({});
        mount();
        await act(async () => {});
        expect(patch.mock.calls.length > 0).toBe(resends);
    });
});

describe("language on a new device", () => {
    it("opens in the account's language when the device never chose one", async () => {
        get.mockResolvedValue({ data: { language: "ja" } });
        renderHook(() => useReportUiLanguage());
        await waitFor(() => expect(setLocale).toHaveBeenCalledWith("ja"));
        expect(patch).not.toHaveBeenCalled();
    });

    it("keeps following the account after taking its language", async () => {
        localStorage.setItem("genos-locale", "ja");
        localStorage.setItem("genos-locale-adopted", "ja");
        locale = "ja";
        get.mockResolvedValue({ data: { language: "fr" } });
        renderHook(() => useReportUiLanguage());
        await waitFor(() => expect(setLocale).toHaveBeenCalledWith("fr"));
        expect(patch).not.toHaveBeenCalled();
    });

    it("keeps the device's own choice and reports it", async () => {
        localStorage.setItem("genos-locale", "en");
        get.mockResolvedValue({ data: { language: "ja" } });
        renderHook(() => useReportUiLanguage());
        await waitFor(() => expect(sent()).toEqual([{ language: "en" }]));
        expect(setLocale).not.toHaveBeenCalled();
    });
});
