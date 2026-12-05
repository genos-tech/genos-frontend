import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import appSource from "../App.tsx?raw";
import { UiLanguageBridge } from "../hooks/common/UiLanguageBridge";
import { I18nProvider } from "../i18n";

const get = vi.fn();
const patch = vi.fn();

vi.mock("../services/api", () => ({ authApi: () => ({ get, patch }) }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));

const mount = () => {
    const tree = () => (
        <I18nProvider>
            <UiLanguageBridge />
        </I18nProvider>
    );
    const view = render(tree());
    return () => view.rerender(tree());
};

describe("the UI language report (MIP-2836)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    it("reads the preference once, however often the app renders", async () => {
        localStorage.setItem("genos-locale", "en");
        get.mockResolvedValue({ data: { language: "en" } });
        const rerender = mount();
        rerender();
        rerender();
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(get).toHaveBeenCalledTimes(1);
        expect(patch).not.toHaveBeenCalled();
    });

    it("reports the language the device shows over the stored one", async () => {
        localStorage.setItem("genos-locale", "ja");
        get.mockResolvedValue({ data: { language: "en" } });
        mount();
        await waitFor(() =>
            expect(patch).toHaveBeenCalledWith("/user/preferences/language/", { language: "ja" })
        );
    });

    it("does not adopt an 'en' on a device that never chose (the bug wrote it)", async () => {
        const language = vi.spyOn(navigator, "language", "get").mockReturnValue("ja-JP");
        const languages = vi.spyOn(navigator, "languages", "get").mockReturnValue(["ja-JP"]);
        get.mockResolvedValue({ data: { language: "en" } });
        mount();
        await waitFor(() =>
            expect(patch).toHaveBeenCalledWith("/user/preferences/language/", { language: "ja" })
        );
        expect(localStorage.getItem("genos-locale")).toBeNull();
        language.mockRestore();
        languages.mockRestore();
    });

    it("is mounted as the component, not called in the app shell", () => {
        expect(appSource).toContain("<UiLanguageBridge />");
        expect(appSource).not.toContain("useReportUiLanguage()");
    });
});
