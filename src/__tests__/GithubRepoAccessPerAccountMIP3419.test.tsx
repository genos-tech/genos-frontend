/**
 * MIP-3419: on an App connection the Repository access card shows one row per GitHub account
 * (personal account and organizations): "Installed" with THAT installation's own settings page,
 * or "Not installed" with a way to install. One generic link could not say which account it meant.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GithubRepoAccessSection } from "../features/integrations/components/GithubRepoAccessSection";
import { listAccessibleRepos } from "../features/integrations/services/github";
import { redirectToOAuthConnect } from "../features/integrations/services/oauth";

vi.mock("../features/integrations/services/github", async () => {
    const actual = await vi.importActual<
        typeof import("../features/integrations/services/github")
    >("../features/integrations/services/github");
    return { ...actual, listAccessibleRepos: vi.fn() };
});

vi.mock("../features/integrations/services/oauth", () => ({ redirectToOAuthConnect: vi.fn() }));

const INSTALL = "https://github.com/apps/genos-test-app/installations/new";
const inst = (id: number, login: string, type: string) => ({
    installation_id: id,
    account_login: login,
    account_type: type,
    repository_selection: "selected",
    suspended: false,
    manage_url:
        type === "Organization"
            ? `https://github.com/organizations/${login}/settings/installations/${id}`
            : `https://github.com/settings/installations/${id}`,
});

const renderCard = () =>
    render(
        <CssVarsProvider>
            <GithubRepoAccessSection accessToken="tok" appMode />
        </CssVarsProvider>
    );

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("Repository access, App connection", () => {
    it("each installed account links to its own installation settings", async () => {
        vi.mocked(listAccessibleRepos).mockResolvedValue({
            repos: [],
            owners: [
                { login: "genos-tech", type: "Organization", repo_count: 7 },
                { login: "kentarokamiyajp", type: "User", repo_count: 1 },
            ],
            truncated: false,
            manage_url: INSTALL,
            installations: [
                inst(11, "genos-tech", "Organization"),
                inst(12, "kentarokamiyajp", "User"),
            ],
        });
        renderCard();
        const org = await screen.findByRole("link", { name: /Settings of genos-tech on GitHub/ });
        expect(org.getAttribute("href")).toBe(
            "https://github.com/organizations/genos-tech/settings/installations/11"
        );
        const me = screen.getByRole("link", { name: /Settings of kentarokamiyajp on GitHub/ });
        expect(me.getAttribute("href")).toBe("https://github.com/settings/installations/12");
        expect(screen.getAllByText("Installed")).toHaveLength(2);
    });

    const notInstalled = () =>
        vi.mocked(listAccessibleRepos).mockResolvedValue({
            repos: [],
            owners: [{ login: "octo", type: "User", repo_count: 8, account_id: 99 }],
            truncated: false,
            manage_url: INSTALL,
            installations: [inst(11, "genos-tech", "Organization")],
        });

    it("an account without the App installs through the signed connect call, aimed at it", async () => {
        notInstalled();
        vi.mocked(redirectToOAuthConnect).mockResolvedValue(true);
        renderCard();
        expect(await screen.findByText("Not installed")).toBeTruthy();
        // Only public repos are visible without the App: the count says so.
        expect(screen.getByText("8 public repos")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Install on octo on GitHub" }));
        expect(redirectToOAuthConnect).toHaveBeenCalledWith(
            "github",
            "tok",
            undefined,
            expect.any(Function),
            { accountId: 99 }
        );
        // An installation that shows no repositories yet still gets its row.
        expect(
            screen.getByRole("link", { name: /Settings of genos-tech on GitHub/ })
        ).toBeTruthy();
    });

    it("no link goes straight to GitHub's install page: it would install and never link", async () => {
        notInstalled();
        const { container } = renderCard();
        await screen.findByText("Not installed");
        expect(container.querySelector('a[href*="/installations/new"]')).toBeNull();
    });

    it("install on another account names no account, and a failed start shows why", async () => {
        notInstalled();
        vi.mocked(redirectToOAuthConnect).mockImplementation(async (_p, _t, _n, onError) => {
            onError?.("Only a team owner or editor can do this.");
            return false;
        });
        renderCard();
        const button = await screen.findByRole("button", { name: "Install on another account" });
        fireEvent.click(button);
        expect(await screen.findByText("Only a team owner or editor can do this.")).toBeTruthy();
        expect(vi.mocked(redirectToOAuthConnect).mock.calls[0][4]).toEqual({
            accountId: undefined,
        });
        expect((button as HTMLButtonElement).disabled).toBe(false);
    });
});
