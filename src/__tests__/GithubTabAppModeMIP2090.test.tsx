/**
 * MIP-2090: the GitHub tab is the person's open pull requests and the repo-access card, which says
 * the selection is made on GitHub when the person's connection is the GitHub App. The tab offers no
 * per-repository setup: the App delivers the events.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GithubTab } from "../features/integrations/IntegrationsHome";
import {
    hasGithubAppConnection,
    isGithubConnected,
    type ConnectionsResponse,
} from "../features/integrations/services/connections";

vi.mock("../features/integrations/services/github", async () => {
    const actual = await vi.importActual<
        typeof import("../features/integrations/services/github")
    >("../features/integrations/services/github");
    return {
        ...actual,
        listMyPulls: vi.fn().mockResolvedValue({ pulls: [] }),
        listAccessibleRepos: vi.fn().mockResolvedValue({
            repos: [],
            owners: [],
            truncated: false,
            manage_url: "https://github.com/apps/genos-test-app/installations/new",
        }),
    };
});

const renderTab = (appCredential: boolean) =>
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <GithubTab accessToken="tok" appCredential={appCredential} githubConnected />
            </MemoryRouter>
        </CssVarsProvider>
    );

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("GitHub tab", () => {
    it("a person on the OAuth connection: the access card with its re-authorize button is the last thing on the tab", async () => {
        const { container } = renderTab(false);
        expect(await screen.findByRole("button", { name: "Re-authorize GitHub" })).toBeTruthy();
        expect(screen.getByText(/reaches GitHub with your account's permissions/)).toBeTruthy();
        expect(screen.queryByText(/webhook/i)).toBeNull();
        expect(screen.queryByRole("textbox")).toBeNull();
        // The tab's title, its empty list and the card: no empty card or divider follows them.
        const stack = container.querySelector(".MuiStack-root")!;
        expect(stack.children).toHaveLength(3);
        expect(stack.lastElementChild!.textContent).toMatch(/Re-authorize GitHub/);
    });

    it("a person on the App: the access card points at the installation", async () => {
        renderTab(true);
        expect(await screen.findByText(/through the GitHub App/)).toBeTruthy();
        expect(screen.queryByText(/webhook/i)).toBeNull();
        expect(screen.queryByRole("button", { name: "Re-authorize GitHub" })).toBeNull();
        expect(
            await screen.findByRole("button", { name: "Install on another account" })
        ).toBeTruthy();
    });
});

describe("what counts as the App", () => {
    const data = (over: Partial<ConnectionsResponse>): ConnectionsResponse => ({
        primary_auth_provider: "email",
        connections: [],
        ...over,
    });
    const inst = {
        installation_id: 1,
        account_login: "a",
        account_type: "User" as const,
        repository_selection: "all" as const,
        suspended: false,
        manage_url: "https://github.com/settings/installations/1",
    };
    const app = (over: object = {}) => ({
        enabled: true,
        team_id: "t",
        can_link: true,
        installations: [inst],
        ...over,
    });

    const row = (provider: "github" | "github_app") => ({
        id: "x",
        provider,
        provider_email: null,
        label: "x",
        scopes: [],
        connected_at: "",
        is_primary: false,
    });

    it("an App authorization alone is a GitHub connection while the App is on", () => {
        const on = { github_app: app({ installations: [] }) };
        expect(isGithubConnected(data({ ...on, connections: [row("github_app")] }))).toBe(true);
        expect(isGithubConnected(data({ connections: [row("github")] }))).toBe(true);
        expect(isGithubConnected(data({}))).toBe(false);
        expect(isGithubConnected(null)).toBe(false);
    });

    it("a leftover App row with the switch off is inert: not a connection", () => {
        expect(isGithubConnected(data({ connections: [row("github_app")] }))).toBe(false);
        expect(
            isGithubConnected(
                data({ github_app: app({ enabled: false }), connections: [row("github_app")] })
            )
        ).toBe(false);
    });

    it("the person's own credential is the App only with the block and an App row", () => {
        expect(hasGithubAppConnection(data({ connections: [row("github_app")] }))).toBe(false);
        expect(
            hasGithubAppConnection(data({ github_app: app(), connections: [row("github")] }))
        ).toBe(false);
        expect(
            hasGithubAppConnection(data({ github_app: app(), connections: [row("github_app")] }))
        ).toBe(true);
    });
});
