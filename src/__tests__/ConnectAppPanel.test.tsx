/**
 * Settings -> Developer -> Connected apps -> "Connect your AI" (MIP-2020; the OAuth way, no API key).
 *
 * One test per state the panel can be in: list still loading, nothing connected (open),
 * apps connected (collapsed, openable), list failed to load (open), one tab per app,
 * the connection check (not connected, connected without and with activity), the Free
 * plan notice, the preference with its per-app "where to paste", the address copied,
 * the clipboard missing or refusing (the text is selected instead), and no API origin
 * (the address rows are left out rather than shown relative).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    latestActivity,
    OPEN_PLAN_EVENT,
    openConnectAppPanel,
    requestConnectSetup,
    takePendingSetup,
} from "../components/layout/connectAppPanelHelpers";
import { ConnectedAppsSection } from "../components/layout/ConnectedAppsSection";
import { enFull as en } from "../i18n/locales/en/full";
import {
    CLAUDE_DIRECTORY_URL,
    CLAUDE_PLUGIN_DIRECTORY_URL,
    PLUGIN_COMMANDS,
    PLUGIN_REPO_URL,
    PLUGIN_ZIP_URL,
} from "../utils/mcpConnect";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

const listMcpConnections = vi.fn();
const fetchAgentQuiet = vi.fn();
vi.mock("../services/mcpConnections", () => ({
    listMcpConnections: (...a: unknown[]) => listMcpConnections(...a),
    updateMcpConnection: vi.fn(),
    revokeMcpConnection: vi.fn(),
    fetchAgentQuiet: (...a: unknown[]) => fetchAgentQuiet(...a),
}));

const fetchAgentFeatures = vi.fn();
vi.mock("../services/agentApi", () => ({
    fetchAgentFeatures: (...a: unknown[]) => fetchAgentFeatures(...a),
}));

const fetchFirstSteps = vi.fn();
vi.mock("../features/firstSteps/firstStepsApi", () => ({
    fetchFirstSteps: (...a: unknown[]) => fetchFirstSteps(...a),
}));

const render = (ui: React.ReactElement) => rtlRender(<CssVarsProvider>{ui}</CssVarsProvider>);

const c = en.settings.connectedApps.connect;
const ai = en.settings.connectedApps.connectAi;
const ORIGIN = "https://api.example.test";
const ADDRESS = `${ORIGIN}/api/public/v1/mcp/core`;

const CONN = {
    id: "c1",
    client: { name: "Claude", kind: "registered" as const, host: "", url: "" },
    scope: "write" as const,
    allowDestructive: false,
    defaultTeamId: "t1",
    teamIds: ["t1"],
    teams: [{ id: "t1", name: "Alpha" }],
    lastUsedAt: null,
    createdAt: "2026-11-06T00:00:00Z",
};

const toggle = () => screen.getByRole("button", { name: new RegExp(`^${ai.title}`) });
const openTab = async (name: string) => {
    await userEvent.setup().click(screen.getByRole("tab", { name }));
};

beforeEach(() => {
    vi.stubEnv("VITE_DJANGO_URL", ORIGIN);
    listMcpConnections.mockReset();
    listMcpConnections.mockResolvedValue({ connections: [], availableTeams: [] });
    fetchAgentQuiet.mockReset();
    fetchAgentQuiet.mockResolvedValue({ connected: false, quiet: false, days: 3 });
    fetchAgentFeatures.mockReset();
    fetchAgentFeatures.mockResolvedValue({ tier: "core" });
    fetchFirstSteps.mockReset();
    fetchFirstSteps.mockResolvedValue(null);
});

afterEach(() => {
    vi.unstubAllEnvs();
    window.getSelection()?.removeAllRanges();
});

describe("Connect your AI panel", () => {
    it("is not drawn until the list has answered (its default would flip)", () => {
        listMcpConnections.mockReturnValue(new Promise(() => {}));
        render(<ConnectedAppsSection />);
        expect(screen.queryByTestId("connect-app-panel")).toBeNull();
        expect(screen.queryByText(ai.title)).toBeNull();
    });

    it("is open when nothing is connected: three app tabs, the first one's steps, the preference and the notes", async () => {
        render(<ConnectedAppsSection />);
        expect(await screen.findByText("No apps connected yet.")).toBeTruthy();
        expect(toggle().getAttribute("aria-expanded")).toBe("true");

        const tabs = screen.getAllByRole("tab");
        expect(tabs.map((t) => t.textContent)).toEqual([
            ai.tabClaudeCode,
            ai.tabClaudeDesktop,
            ai.tabChatgpt,
        ]);
        expect(screen.getByRole("tablist", { name: ai.tabsAria })).toBeTruthy();
        // Claude Code first: install, sign in, run /genos:setup. Three steps, not ten minutes.
        expect(screen.getAllByRole("listitem")).toHaveLength(ai.claudeCodeSteps.length);
        for (const step of ai.claudeCodeSteps) {
            expect(screen.getByText(step, { exact: false })).toBeTruthy();
        }
        // The "paste the whole address" warning is about an address: not on this tab.
        expect(screen.queryByText(c.trap)).toBeNull();
        expect(screen.getByText(c.revoke)).toBeTruthy();
    });

    it("says nothing about being connected when the list could not be loaded", async () => {
        listMcpConnections.mockResolvedValue(null);
        render(<ConnectedAppsSection />);
        await screen.findByText("Couldn't load your connected apps.");
        expect(screen.queryByTestId("connect-status")).toBeNull();
        expect(screen.queryByText(ai.statusNone)).toBeNull();
    });

    it("Claude Code: each plugin command in its own box, and the one-command connection on its own", async () => {
        render(<ConnectedAppsSection />);
        const add = await screen.findByTestId("mcp-plugin-command");
        expect(add.textContent).toBe("/plugin marketplace add genos-tech/genos-claude-plugin");
        const install = screen.getByTestId("mcp-plugin-command-2");
        expect(install.textContent).toBe("/plugin install genos@genos");
        expect(screen.getByText(ai.claudeCodeThen)).toBeInTheDocument();
        // VS Code's panel has no `/plugin`: it gets its window and the name to add (MIP-4297).
        const marketplace = screen.getByTestId("mcp-plugin-marketplace");
        expect(marketplace.textContent).toBe("genos-tech/genos-claude-plugin");
        expect(marketplace.getAttribute("dir")).toBe("ltr");
        expect(
            screen.getByText(c.claudeCodeVsCode.replace("{command}", "/plugins"))
        ).toBeInTheDocument();
        const block = screen.getByTestId("mcp-command");
        expect(block.textContent).toBe(`claude mcp add --transport http genos ${ADDRESS}`);
        expect(block.textContent).not.toMatch(/--header|ApiKey|team_id/);
        expect(block.getAttribute("dir")).toBe("ltr");
        expect(block.getAttribute("translate")).toBe("no");
        expect(screen.getByRole("link", { name: c.pluginRepoLink }).getAttribute("href")).toBe(
            PLUGIN_REPO_URL
        );
    });

    it("claude.ai and Desktop: two steps, the directory link, the fallback address, and the zip link", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await openTab(ai.tabClaudeDesktop);
        expect(screen.getByTestId("mcp-address").textContent).toBe(ADDRESS);
        expect(screen.getAllByRole("listitem")).toHaveLength(ai.claudeDesktopSteps.length);
        // The address trap sits where the address is pasted.
        expect(screen.getByText(c.trap)).toBeTruthy();
        // The main path is the directory (MIP-3261); the address is the fallback.
        const directory = screen.getByRole("link", { name: ai.claudeDirectoryLink });
        expect(directory.getAttribute("href")).toBe(CLAUDE_DIRECTORY_URL);
        expect(directory.getAttribute("target")).toBe("_blank");
        expect(directory.getAttribute("rel")).toContain("noopener");
        expect(ai.claudeDesktopSteps[0]).toContain("Community");
        expect(ai.claudeDesktopSteps[0]).toContain("Connect to Claude");
        expect(ai.claudeDesktopSteps[0]).not.toMatch(/not listed|custom connector/i);
        expect(screen.getByText(ai.claudeDesktopFallback)).toBeTruthy();
        // Another app's own menu names stay as it shows them.
        expect(ai.claudeDesktopFallback).toMatch(
            /Plugins.*Customize.*Connectors.*Add custom connector/
        );
        // The skills: the plugin in Claude's directory, and the zip only as its fallback (MIP-3265).
        const plugin = screen.getByRole("link", { name: c.pluginDirectoryLink });
        expect(plugin.getAttribute("href")).toBe(CLAUDE_PLUGIN_DIRECTORY_URL);
        expect(plugin.getAttribute("target")).toBe("_blank");
        expect(plugin.getAttribute("rel")).toContain("noopener");
        expect(screen.getByText(c.pluginDesktopLabel)).toBeTruthy();
        expect(screen.getByText(c.pluginZipFallback, { exact: false })).toBeTruthy();
        const zip = screen.getByRole("link", { name: c.pluginZipLink });
        expect(zip.getAttribute("href")).toBe(PLUGIN_ZIP_URL);
        expect(zip.getAttribute("target")).toBe("_blank");
        expect(zip.getAttribute("rel")).toContain("noopener");
    });

    it("ChatGPT: the steps, the address, and the honest 'not tested end to end' note", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await openTab(ai.tabChatgpt);
        expect(screen.getAllByRole("listitem")).toHaveLength(ai.chatgptSteps.length);
        expect(screen.getByTestId("mcp-address").textContent).toBe(ADDRESS);
        expect(screen.getByText(ai.chatgptNote)).toBeTruthy();
    });

    it("is collapsed under the list when apps are connected, and opens on click", async () => {
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: [] });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("mcp-command")).toBeNull();
        // The header still says it is connected while it is closed.
        expect(within(toggle()).getByText(ai.statusConnected)).toBeTruthy();

        const user = userEvent.setup();
        await user.click(toggle());
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        // The toggle names the region it controls, and the region is labelled by it.
        const region = screen.getByRole("region", { name: ai.title });
        expect(toggle().getAttribute("aria-controls")).toBe(region.id);
        expect(within(region).getByTestId("mcp-command")).toBeTruthy();

        await user.click(toggle());
        expect(screen.queryByTestId("mcp-command")).toBeNull();
    });

    it("is open when the list could not be loaded: the how-to does not depend on it", async () => {
        listMcpConnections.mockResolvedValue(null);
        render(<ConnectedAppsSection />);
        await screen.findByText("Couldn't load your connected apps.");
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("mcp-command")).toBeTruthy();
    });

    it("keeps the person's choice when the list finishes loading afterwards", async () => {
        let resolve: (v: unknown) => void = () => {};
        listMcpConnections.mockReturnValue(new Promise((r) => (resolve = r)));
        render(<ConnectedAppsSection />);
        act(() => resolve({ connections: [CONN], availableTeams: [] }));
        await screen.findByTestId("connected-app");
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("leaves the address rows out when the API origin is unknown, and the steps still read", async () => {
        vi.stubEnv("VITE_DJANGO_URL", "");
        vi.stubEnv("VITE_API_BASE_URL", "");
        render(<ConnectedAppsSection />);
        await screen.findByText("No apps connected yet.");
        expect(screen.queryByTestId("mcp-command")).toBeNull();
        await openTab(ai.tabClaudeDesktop);
        expect(screen.queryByTestId("mcp-address")).toBeNull();
        expect(screen.getByText(ai.claudeDesktopSteps[1], { exact: false })).toBeTruthy();
    });

    it("derives the address from the legacy /api/v2 base when only that is set", async () => {
        vi.stubEnv("VITE_DJANGO_URL", "");
        vi.stubEnv("VITE_API_BASE_URL", `${ORIGIN}/api/v2/`);
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-command");
        await openTab(ai.tabClaudeDesktop);
        expect(screen.getByTestId("mcp-address").textContent).toBe(ADDRESS);
    });
});

describe("the no-activity line (MIP-2022)", () => {
    const connected = () =>
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: [] });

    it("shows one quiet line under the header, even while the panel is collapsed, when the check says quiet", async () => {
        connected();
        fetchAgentQuiet.mockResolvedValue({ connected: true, quiet: true, days: 3 });
        render(<ConnectedAppsSection />);
        const line = await screen.findByTestId("agent-quiet-notice");
        expect(line.textContent).toContain("Your AI app hasn't recorded anything in 3 days.");
        expect(line.textContent).toContain(ai.quietAction);
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        // Quiet: not an alert, nothing announced.
        expect(within(line).queryByRole("alert")).toBeNull();
        expect(line.closest("[role=alert]")).toBeNull();
    });

    it("'Check the setup' opens the steps", async () => {
        connected();
        fetchAgentQuiet.mockResolvedValue({ connected: true, quiet: true, days: 3 });
        render(<ConnectedAppsSection />);
        await userEvent.setup().click(await screen.findByRole("button", { name: ai.quietAction }));
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByRole("tablist", { name: ai.tabsAria })).toBeTruthy();
    });

    it("says nothing when the check says an agent wrote recently, failed, or nothing is connected", async () => {
        connected();
        fetchAgentQuiet.mockResolvedValue({ connected: true, quiet: false, days: 3 });
        const first = render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await waitFor(() => expect(fetchAgentQuiet).toHaveBeenCalled());
        expect(screen.queryByTestId("agent-quiet-notice")).toBeNull();
        first.unmount();

        fetchAgentQuiet.mockReset();
        fetchAgentQuiet.mockResolvedValue(null);
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await waitFor(() => expect(fetchAgentQuiet).toHaveBeenCalled());
        expect(screen.queryByTestId("agent-quiet-notice")).toBeNull();
    });

    it("does not even ask while nothing is connected", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByText("No apps connected yet.");
        expect(fetchAgentQuiet).not.toHaveBeenCalled();
        expect(screen.queryByTestId("agent-quiet-notice")).toBeNull();
    });

    it("a request from the Genos page opens the panel as soon as it mounts", async () => {
        connected();
        requestConnectSetup();
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(takePendingSetup()).toBe(false); // consumed once
    });
});

describe("the connection check", () => {
    it("is a neutral line, not a warning, when nothing is connected", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        const status = screen.getByTestId("connect-status");
        expect(status.textContent).toBe(ai.statusNone);
        expect(within(status).queryByRole("alert")).toBeNull();
    });

    it("says Connected, and that no agent activity has been seen yet, for a connection never used", async () => {
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: [] });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await userEvent.setup().click(toggle());
        const status = screen.getByTestId("connect-status");
        expect(status.textContent).toContain(ai.statusConnected);
        expect(status.textContent).toContain(ai.statusNoActivity);
    });

    it("says when an agent was last seen: the most recent use over all connections", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-22T12:00:00Z"));
        try {
            listMcpConnections.mockResolvedValue({
                connections: [
                    { ...CONN, id: "a", lastUsedAt: "2026-11-19T12:00:00Z" },
                    { ...CONN, id: "b", lastUsedAt: "2026-11-22T09:00:00Z" },
                    { ...CONN, id: "c", lastUsedAt: null },
                ],
                availableTeams: [],
            });
            render(<ConnectedAppsSection />);
            await screen.findAllByTestId("connected-app");
            await userEvent.setup({ advanceTimers: () => {} }).click(toggle());
            const status = screen.getByTestId("connect-status");
            expect(status.textContent).toContain(ai.statusConnected);
            expect(status.textContent).toContain("Agent activity seen 3 hours ago");
        } finally {
            vi.useRealTimers();
        }
    });

    it("latestActivity picks the newest parsable time and ignores the rest", () => {
        expect(latestActivity([])).toBeNull();
        expect(latestActivity([{ lastUsedAt: null }])).toBeNull();
        expect(latestActivity([{ lastUsedAt: "not a time" }])).toBeNull();
        expect(
            latestActivity([
                { lastUsedAt: "2026-11-01T00:00:00Z" },
                { lastUsedAt: "2026-11-20T00:00:00Z" },
                { lastUsedAt: null },
            ])
        ).toBe("2026-11-20T00:00:00Z");
    });
});

describe("the Free plan notice", () => {
    it("says the connector needs Core and links to Plan & Usage, which the Settings modal listens for", async () => {
        fetchAgentFeatures.mockResolvedValue({ tier: "free" });
        render(<ConnectedAppsSection />);
        const notice = await screen.findByTestId("connect-free-plan");
        expect(notice.textContent).toContain(ai.freePlan);
        const onPlan = vi.fn();
        window.addEventListener(OPEN_PLAN_EVENT, onPlan);
        try {
            await userEvent
                .setup()
                .click(within(notice).getByRole("button", { name: en.settings.tabs.planUsage }));
            expect(onPlan).toHaveBeenCalledTimes(1);
        } finally {
            window.removeEventListener(OPEN_PLAN_EVENT, onPlan);
        }
    });

    it("is absent on a paid plan, and when the plan could not be read", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await waitFor(() => expect(fetchAgentFeatures).toHaveBeenCalled());
        expect(screen.queryByTestId("connect-free-plan")).toBeNull();
    });

    it("is absent when the plan could not be read (the notice is an extra, never a blocker)", async () => {
        fetchAgentFeatures.mockResolvedValue(null);
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await waitFor(() => expect(fetchAgentFeatures).toHaveBeenCalled());
        expect(screen.queryByTestId("connect-free-plan")).toBeNull();
    });
});

describe("the one-line preference", () => {
    it("is copyable, and says where to paste it for the app on the open tab", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        expect(screen.getByTestId("mcp-preference").textContent).toBe(ai.prefText);
        const where = () => screen.getByTestId("mcp-preference-where").textContent;
        expect(where()).toBe(ai.prefWhereClaudeCode);
        await openTab(ai.tabClaudeDesktop);
        expect(where()).toBe(ai.prefWhereClaudeDesktop);
        expect(where()).toContain("Settings → Profile");
        await openTab(ai.tabChatgpt);
        expect(where()).toBe(ai.prefWhereChatgpt);
        expect(where()).toMatch(/custom instructions/i);

        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        await user.click(screen.getByRole("button", { name: ai.prefCopyAria }));
        expect(writeText).toHaveBeenCalledWith(ai.prefText);
    });

    it("selects the sentence and says so when the clipboard refuses", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-preference");
        const user = userEvent.setup();
        vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
        await user.click(screen.getByRole("button", { name: ai.prefCopyAria }));
        expect(await screen.findByText(c.copyFailed)).toBeTruthy();
        expect(window.getSelection()?.toString()).toBe(ai.prefText);
    });
});

describe("copying", () => {
    it("copies the exact address and says Copied", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await openTab(ai.tabClaudeDesktop);
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        await user.click(screen.getByRole("button", { name: c.copyAria }));
        expect(writeText).toHaveBeenCalledWith(ADDRESS);
        await waitFor(() =>
            expect(screen.getByRole("button", { name: c.copyAria }).textContent).toContain(
                c.copied
            )
        );
        // Announced as well, not only a changed label.
        expect(screen.getAllByRole("status").some((el) => el.textContent === c.copied)).toBe(true);
    });

    it("copies the command from its own button", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-command");
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        await user.click(screen.getByRole("button", { name: c.copyCommandAria }));
        expect(writeText).toHaveBeenCalledWith(`claude mcp add --transport http genos ${ADDRESS}`);
    });

    // MIP-4262: pasted together they are one refused command, so no button copies both.
    it("copies one plugin command at a time", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        for (const command of PLUGIN_COMMANDS) {
            await user.click(screen.getByRole("button", { name: `${c.copy}: ${command}` }));
            expect(writeText).toHaveBeenLastCalledWith(command);
        }
    });

    it("selects the text and says so when the clipboard refuses", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await openTab(ai.tabClaudeDesktop);
        const user = userEvent.setup();
        vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
        await user.click(screen.getByRole("button", { name: c.copyAria }));
        expect(await screen.findByText(c.copyFailed)).toBeTruthy();
        expect(window.getSelection()?.toString()).toBe(ADDRESS);
        expect(screen.queryByText(c.copied, { selector: "button *" })).toBeNull();
    });

    it("selects the text when there is no clipboard API at all", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("mcp-plugin-command");
        await openTab(ai.tabClaudeDesktop);
        const user = userEvent.setup();
        Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
        await user.click(screen.getByRole("button", { name: c.copyAria }));
        expect(await screen.findByText(c.copyFailed)).toBeTruthy();
        expect(window.getSelection()?.toString()).toBe(ADDRESS);
    });
});

describe("pointing at the panel from elsewhere", () => {
    it("opens it when it is collapsed", async () => {
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: [] });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        act(() => openConnectAppPanel());
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("does nothing, and does not throw, when the panel is not on screen", () => {
        expect(() => openConnectAppPanel()).not.toThrow();
    });
});

/** The way back into the first steps (MIP-4187). */
describe("the first steps link", () => {
    beforeEach(() => localStorage.setItem("teamId", "t1"));
    afterEach(() => localStorage.removeItem("teamId"));

    it("shows on a connected, folded panel until there is a first record", async () => {
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: [] });
        fetchFirstSteps.mockResolvedValue({ connected: true, app: "claude", record: null });
        render(<ConnectedAppsSection />);
        const link = await screen.findByRole("link", { name: ai.startJob });
        expect(link.getAttribute("href")).toBe("/first-steps");
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("offers to connect when nothing is connected", async () => {
        fetchFirstSteps.mockResolvedValue({ connected: false, app: null, record: null });
        render(<ConnectedAppsSection />);
        expect(await screen.findByRole("link", { name: ai.startHere })).toBeTruthy();
    });

    it("is gone once there is a record", async () => {
        fetchFirstSteps.mockResolvedValue({ connected: true, app: "claude", record: {} });
        render(<ConnectedAppsSection />);
        await waitFor(() => expect(fetchFirstSteps).toHaveBeenCalled());
        await screen.findByText(ai.title);
        expect(screen.queryByRole("link", { name: ai.startJob })).toBeNull();
    });
});
