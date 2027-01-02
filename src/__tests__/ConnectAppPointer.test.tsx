/**
 * The API-keys block points people who came for a key, or for a connected app (MIP-4352), to
 * the AI apps tab: Claude and ChatGPT connect with a sign-in, not a key. The pointer sits on
 * another tab than the panel, so it reaches it through `openConnectAppPanel`.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OPEN_AI_APPS_EVENT, takePendingSetup } from "../components/layout/connectAppPanelHelpers";
import { DeveloperSettingsSection } from "../components/layout/DeveloperSettingsSection";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

vi.mock("../services/developerApi", async () => {
    const actual = await vi.importActual<typeof import("../services/developerApi")>(
        "../services/developerApi"
    );
    return {
        ...actual,
        listApiKeys: vi.fn().mockResolvedValue([]),
        listWebhooks: vi.fn().mockResolvedValue([]),
        listTeamApiKeys: vi.fn().mockResolvedValue(null),
        listTeamSecurityEvents: vi.fn().mockResolvedValue(null),
    };
});

const render = (ui: React.ReactElement) => rtlRender(<CssVarsProvider>{ui}</CssVarsProvider>);

const k = en.settings.developer.keys;

describe("API keys: pointer to connecting an app", () => {
    beforeEach(() => vi.clearAllMocks());

    it("says no key is needed to connect Claude or ChatGPT, and links to AI apps", async () => {
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(await screen.findByText(k.connectPointer, { exact: false })).toBeTruthy();
        expect(k.connectPointer + " " + k.connectPointerLink).toBe(
            "Claude, ChatGPT and other connected apps need no key: open AI apps."
        );
        expect(screen.getByRole("button", { name: k.connectPointerLink })).toBeTruthy();
    });

    it("pressing it asks for the AI apps tab, with the steps to be opened there", async () => {
        const asked = vi.fn();
        window.addEventListener(OPEN_AI_APPS_EVENT, asked);
        render(<DeveloperSettingsSection teamId="t1" />);
        await userEvent
            .setup()
            .click(await screen.findByRole("button", { name: k.connectPointerLink }));
        window.removeEventListener(OPEN_AI_APPS_EVENT, asked);

        expect(asked).toHaveBeenCalledOnce();
        expect(takePendingSetup()).toBe(true);
    });
});
