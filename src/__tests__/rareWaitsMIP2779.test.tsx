/** MIP-2779: switching language shows the top bar while the strings download. */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useTranslation } from "../i18n";
import { I18nProvider } from "../i18n/I18nProvider";
import { isPending } from "../services/pending/pendingStore";

describe("language switch", () => {
    it("is pending from the pick until the new language is in", async () => {
        const { result } = renderHook(() => useTranslation(), { wrapper: I18nProvider });

        act(() => result.current.setLocale("ja"));
        expect(isPending()).toBe(true);

        await act(async () => {
            const { loadLocale } = await import("../i18n/localeLoaders");
            await loadLocale("ja");
        });
        expect(result.current.locale).toBe("ja");
        expect(isPending()).toBe(false);
    });
});
