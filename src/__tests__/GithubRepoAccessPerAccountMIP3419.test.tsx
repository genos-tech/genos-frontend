/**
 * MIP-3419: on an App connection the Repository access card shows one row per GitHub account
 * (personal account and organizations): "Installed" with THAT installation's own settings page,
 * or "Not installed" with a way to install. One generic link could not say which account it meant.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GithubRepoAccessSection } from "../features/integrations/components/GithubRepoAccessSection";
import { listAccessibleRepos } from "../features/integrations/services/github";

vi.mock("../features/integrations/services/github", async () => {
    const actual = await vi.importActual<
        typeof import("../features/integrations/services/github")
    >("../features/integrations/services/github");
    return { ...actual, listAccessibleRepos: vi.fn() };
});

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

    it("an account without the App says so and offers the install page", async () => {
        vi.mocked(listAccessibleRepos).mockResolvedValue({
            repos: [],
            owners: [
                {
                    login: "other-org",
                    type: "Organization",
                    repo_count: 2,
                    install_url: `${INSTALL}/permissions?target_id=99`,
                },
            ],
            truncated: false,
            manage_url: INSTALL,
            installations: [inst(11, "genos-tech", "Organization")],
        });
        renderCard();
        expect(await screen.findByText("Not installed")).toBeTruthy();
        const link = screen.getByRole("link", { name: /Install on other-org on GitHub/ });
        // Aimed at THAT account, not the generic page (which opened the wrong organization).
        expect(link.getAttribute("href")).toBe(`${INSTALL}/permissions?target_id=99`);
        // An installation that shows no repositories yet still gets its row.
        expect(screen.getByText("genos-tech")).toBeTruthy();
        expect(
            screen.getByRole("link", { name: /Settings of genos-tech on GitHub/ })
        ).toBeTruthy();
    });
});
