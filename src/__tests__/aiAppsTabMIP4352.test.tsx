/**
 * MIP-4352: connecting Claude has its own Settings tab, "AI apps", third from the top.
 * "Developer" keeps the keys and the rest, and a link to it still opens it.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    openConnectAppPanel,
    requestConnectSetup,
    takePendingSetup,
} from "../components/layout/connectAppPanelHelpers";
import { OPEN_SETTINGS_EVENT } from "../components/layout/settingsEvents";
import { SETTINGS_TABS, SettingsModal } from "../components/layout/SettingsModal";
import type { SettingsTabKey } from "../manual/settingsMap";
import { resolveSettingsTab } from "../utils/settingsDeepLink";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
}));
vi.mock("../features/integrations/services/connections", () => ({
    findGoogleConnection: () => undefined,
    hasCalendarScope: () => false,
    listConnections: () => Promise.resolve([]),
}));
vi.mock("../features/integrations/services/calendar", () => ({
    listCalendars: () => Promise.resolve([]),
}));
vi.mock("../components/layout/ConnectedAppsSection", () => ({
    ConnectedAppsSection: () => <div data-testid="connected-apps-section" />,
}));
vi.mock("../components/layout/DeveloperSettingsSection", () => ({
    DeveloperSettingsSection: () => <div data-testid="developer-section" />,
}));

const renderModal = (initialTab?: SettingsTabKey) =>
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <SettingsModal initialTab={initialTab} open onClose={vi.fn()} />
            </MemoryRouter>
        </CssVarsProvider>
    );

const selected = () => screen.getByRole("tab", { selected: true }).textContent;

beforeEach(() => {
    localStorage.clear();
    takePendingSetup();
});

describe("the AI apps tab", () => {
    it("is third from the top, and Developer stays last", () => {
        const keys = SETTINGS_TABS.map((tab) => tab.key);
        expect(keys.indexOf("aiApps")).toBe(2);
        expect(keys.at(-1)).toBe("developer");
        renderModal();
        expect(screen.getAllByRole("tab")[2].textContent).toBe("AI apps");
    });

    it("holds the connected apps, which Developer no longer does", async () => {
        renderModal("aiApps");
        const panel = screen.getByRole("tabpanel");
        expect(within(panel).getByTestId("connected-apps-section")).toBeInTheDocument();
        expect(screen.queryByTestId("developer-section")).toBeNull();

        await userEvent.click(screen.getByRole("tab", { name: "Developer" }));
        expect(screen.getByTestId("developer-section")).toBeInTheDocument();
        expect(screen.queryByTestId("connected-apps-section")).toBeNull();
    });

    it("keeps an old link to Developer working, and answers the new one", () => {
        expect(resolveSettingsTab("developer")).toBe("developer");
        expect(resolveSettingsTab("aiApps")).toBe("aiApps");
        renderModal("developer");
        expect(selected()).toBe("Developer");
    });

    it("is where Developer's pointer leads, without closing Settings", () => {
        renderModal("developer");
        act(() => openConnectAppPanel());
        expect(selected()).toBe("AI apps");
    });

    it("is what every request to connect asks for", () => {
        const asked = vi.fn();
        window.addEventListener(OPEN_SETTINGS_EVENT, asked);
        requestConnectSetup();
        window.removeEventListener(OPEN_SETTINGS_EVENT, asked);
        expect(asked.mock.calls[0][0].detail).toEqual({ tab: "aiApps" });
    });
});
