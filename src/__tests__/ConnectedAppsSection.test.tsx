import { CssVarsProvider } from "@mui/joy/styles";
import { render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectedAppsSection } from "../components/layout/ConnectedAppsSection";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

const confirmPassword = vi.fn();
vi.mock("../services/recentAuth", async () => ({
    ...(await vi.importActual<typeof import("../services/recentAuth")>("../services/recentAuth")),
    confirmPassword: (...a: unknown[]) => confirmPassword(...a),
}));

const listMcpConnections = vi.fn();
const updateMcpConnection = vi.fn();
const revokeMcpConnection = vi.fn();
const resumeMcpConnection = vi.fn();
vi.mock("../services/mcpConnections", () => ({
    listMcpConnections: (...a: unknown[]) => listMcpConnections(...a),
    updateMcpConnection: (...a: unknown[]) => updateMcpConnection(...a),
    revokeMcpConnection: (...a: unknown[]) => revokeMcpConnection(...a),
    resumeMcpConnection: (...a: unknown[]) => resumeMcpConnection(...a),
    // The no-activity check (MIP-2022) is not what this file is about: it answers "not quiet".
    fetchAgentQuiet: async () => ({ connected: true, quiet: false, days: 3 }),
}));

const render = (ui: React.ReactElement) => rtlRender(<CssVarsProvider>{ui}</CssVarsProvider>);

const AVAILABLE = [
    { id: "t1", name: "Alpha" },
    { id: "t2", name: "Beta" },
    { id: "t3", name: "Gamma" },
];

const CONN = {
    id: "c1",
    client: { name: "Claude", kind: "registered" as const, host: "", url: "" },
    scope: "write" as const,
    allowDestructive: false,
    defaultTeamId: "t1",
    teamIds: ["t1", "t2"],
    teams: [
        { id: "t1", name: "Alpha" },
        { id: "t2", name: "Beta" },
    ],
    lastUsedAt: null,
    createdAt: "2026-11-06T00:00:00Z",
};

beforeEach(() => {
    listMcpConnections.mockReset();
    updateMcpConnection.mockReset();
    revokeMcpConnection.mockReset();
    resumeMcpConnection.mockReset();
    listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: AVAILABLE });
});

describe("ConnectedAppsSection", () => {
    it("lists each connection with what it may do and where", async () => {
        render(<ConnectedAppsSection />);
        const card = await screen.findByTestId("connected-app");
        expect(within(card).getByText("Claude")).toBeTruthy();
        expect(within(card).getByText("Read & write")).toBeTruthy();
        expect(within(card).queryByText("Can delete")).toBeNull();
        expect(within(card).getByText(/Teams: Alpha, Beta/)).toBeTruthy();
        expect(within(card).getByText(/default Alpha/)).toBeTruthy();
        expect(within(card).getByText("Not used yet")).toBeTruthy();
    });

    it("says so when nothing is connected", async () => {
        listMcpConnections.mockResolvedValue({ connections: [], availableTeams: AVAILABLE });
        render(<ConnectedAppsSection />);
        expect(await screen.findByText("No apps connected yet.")).toBeTruthy();
    });

    it("says so when the list cannot be loaded", async () => {
        listMcpConnections.mockResolvedValue(null);
        render(<ConnectedAppsSection />);
        expect(await screen.findByText("Couldn't load your connected apps.")).toBeTruthy();
    });

    it("revoking asks first, in the page, and removes the card on yes", async () => {
        revokeMcpConnection.mockResolvedValue({ ok: true });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        expect(screen.getByText(/Revoke Claude\? It stops working immediately\./)).toBeTruthy();
        expect(revokeMcpConnection).not.toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        await waitFor(() => expect(revokeMcpConnection).toHaveBeenCalledWith("tok", "c1"));
        await waitFor(() => expect(screen.queryByTestId("connected-app")).toBeNull());
    });

    it("cancelling the confirm revokes nothing", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        await user.click(screen.getByRole("button", { name: "Cancel" }));
        expect(revokeMcpConnection).not.toHaveBeenCalled();
        expect(screen.getByTestId("connected-app")).toBeTruthy();
    });

    it("keeps the card and says so when revoking fails", async () => {
        revokeMcpConnection.mockResolvedValue({ ok: false, gone: false, error: null });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        expect(await screen.findByText("Couldn't revoke that app. Try again.")).toBeTruthy();
        expect(screen.getByTestId("connected-app")).toBeTruthy();
    });

    it("turning write off saves read-only scopes", async () => {
        updateMcpConnection.mockResolvedValue({
            ok: true,
            connection: { ...CONN, scope: "read" },
        });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        await user.click(screen.getByRole("checkbox", { name: "Make changes" }));
        await waitFor(() =>
            expect(updateMcpConnection).toHaveBeenCalledWith("tok", "c1", { scopes: ["mcp:read"] })
        );
        expect(await screen.findByText("Read")).toBeTruthy();
    });

    it("deleting is only offered with write", async () => {
        listMcpConnections.mockResolvedValue({
            connections: [{ ...CONN, scope: "read" }],
            availableTeams: AVAILABLE,
        });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await userEvent.setup().click(screen.getByRole("button", { name: "Change" }));
        expect(
            (screen.getByRole("checkbox", { name: /Allow deleting/ }) as HTMLInputElement).disabled
        ).toBe(true);
    });

    it("removing a team saves the rest and moves the default if needed", async () => {
        updateMcpConnection.mockResolvedValue({
            ...CONN,
            teamIds: ["t2"],
            defaultTeamId: "t2",
            teams: [CONN.teams[1]],
        });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        await user.click(screen.getByRole("button", { name: "Remove Alpha from this app" }));
        await waitFor(() =>
            expect(updateMcpConnection).toHaveBeenCalledWith("tok", "c1", {
                teamIds: ["t2"],
                defaultTeamId: "t2",
            })
        );
    });

    it("the last team cannot be removed", async () => {
        listMcpConnections.mockResolvedValue({
            connections: [{ ...CONN, teamIds: ["t1"], teams: [CONN.teams[0]] }],
            availableTeams: [CONN.teams[0]],
        });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await userEvent.setup().click(screen.getByRole("button", { name: "Change" }));
        expect(
            (
                screen.getByRole("button", {
                    name: "Remove Alpha from this app",
                }) as HTMLButtonElement
            ).disabled
        ).toBe(true);
    });

    it("changing the default team saves it", async () => {
        updateMcpConnection.mockResolvedValue({
            ok: true,
            connection: { ...CONN, defaultTeamId: "t2" },
        });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        await user.click(screen.getByRole("radio", { name: "Make Beta the default team" }));
        await waitFor(() =>
            expect(updateMcpConnection).toHaveBeenCalledWith("tok", "c1", { defaultTeamId: "t2" })
        );
    });

    it("says so when a change cannot be saved", async () => {
        updateMcpConnection.mockResolvedValue({ ok: false, gone: false, error: null });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        await user.click(screen.getByRole("checkbox", { name: "Make changes" }));
        expect(await screen.findByText("Couldn't save that change.")).toBeTruthy();
    });

    it("shows the full address of a client that is a metadata document", async () => {
        listMcpConnections.mockResolvedValue({
            connections: [
                {
                    ...CONN,
                    client: {
                        name: "Docs",
                        kind: "metadata_document",
                        host: "client.vercel.app",
                        url: "https://client.vercel.app/some/team/client.json",
                    },
                },
            ],
            availableTeams: AVAILABLE,
        });
        render(<ConnectedAppsSection />);
        expect(
            await screen.findByText("https://client.vercel.app/some/team/client.json")
        ).toBeTruthy();
    });

    it("shows no address for a registered app", async () => {
        render(<ConnectedAppsSection />);
        const card = await screen.findByTestId("connected-app");
        expect(within(card).queryByText(/https?:\/\//)).toBeNull();
    });

    it("offers only the teams the connection does not have yet", async () => {
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        expect(screen.getByRole("checkbox", { name: "Add Gamma to this app" })).toBeTruthy();
        expect(screen.queryByRole("checkbox", { name: "Add Alpha to this app" })).toBeNull();
        expect(screen.queryByRole("checkbox", { name: "Add Beta to this app" })).toBeNull();
        expect(screen.queryByText(/connect the app again/i)).toBeNull();
    });

    it("adding a team sends the union and keeps the default", async () => {
        updateMcpConnection.mockResolvedValue({
            ok: true,
            connection: {
                ...CONN,
                teamIds: ["t1", "t2", "t3"],
                teams: [...CONN.teams, { id: "t3", name: "Gamma" }],
            },
        });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        await user.click(screen.getByRole("checkbox", { name: "Add Gamma to this app" }));
        await waitFor(() =>
            expect(updateMcpConnection).toHaveBeenCalledWith("tok", "c1", {
                teamIds: ["t1", "t2", "t3"],
                defaultTeamId: "t1",
            })
        );
        // Now it has Gamma, so it is no longer offered.
        await waitFor(() =>
            expect(screen.queryByRole("checkbox", { name: "Add Gamma to this app" })).toBeNull()
        );
    });

    it("offers nothing to add when the member has no other team", async () => {
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: CONN.teams });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await userEvent.setup().click(screen.getByRole("button", { name: "Change" }));
        expect(screen.queryByText("Add a team")).toBeNull();
    });

    it("a change to a connection that is gone says so and refreshes the list", async () => {
        updateMcpConnection.mockResolvedValue({ ok: false, gone: true, error: null });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        listMcpConnections.mockResolvedValue({ connections: [], availableTeams: AVAILABLE });
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Change" }));
        await user.click(screen.getByRole("checkbox", { name: "Make changes" }));
        expect(await screen.findByText("That app was already disconnected.")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("connected-app")).toBeNull());
        expect(listMcpConnections).toHaveBeenCalledTimes(2);
    });

    it("revoking a connection that is already gone just removes the card", async () => {
        revokeMcpConnection.mockResolvedValue({ ok: false, gone: true, error: null });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        listMcpConnections.mockResolvedValue({ connections: [], availableTeams: AVAILABLE });
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        await user.click(screen.getByRole("button", { name: "Revoke" }));
        await waitFor(() => expect(screen.queryByTestId("connected-app")).toBeNull());
        expect(screen.queryByText("Couldn't revoke that app. Try again.")).toBeNull();
    });
});

describe("an app Genos paused after unusual activity (MIP-2259)", () => {
    const PAUSED = { ...CONN, suspendedAt: "2026-11-29T00:00:00Z" };

    beforeEach(() => {
        listMcpConnections.mockResolvedValue({ connections: [PAUSED], availableTeams: AVAILABLE });
    });

    it("says it is paused and re-enables it", async () => {
        resumeMcpConnection.mockResolvedValue({ ok: true, connection: CONN });
        render(<ConnectedAppsSection />);
        const card = await screen.findByTestId("connected-app");
        expect(within(card).getByText("Paused")).toBeTruthy();
        // Not the plan pause: the plan sentence would be wrong here.
        expect(within(card).queryByText(/your plan doesn't include/)).toBeNull();

        await userEvent.setup().click(screen.getByRole("button", { name: "Re-enable Claude" }));
        await waitFor(() =>
            expect(resumeMcpConnection).toHaveBeenCalledWith("tok", "c1", undefined)
        );
        await waitFor(() => expect(screen.queryByText("Paused")).toBeNull());
        expect(screen.queryByRole("button", { name: "Re-enable Claude" })).toBeNull();
    });

    it("stays paused and says so when re-enabling fails", async () => {
        resumeMcpConnection.mockResolvedValue({ ok: false, gone: false, error: null });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        await userEvent.setup().click(screen.getByRole("button", { name: "Re-enable Claude" }));
        expect(await screen.findByText("Couldn't re-enable that app. Try again.")).toBeTruthy();
        expect(screen.getByText("Paused")).toBeTruthy();
    });

    // Re-enabling asks for the password again (MIP-2697).
    it("asks for the password when the server refuses, then re-enables", async () => {
        resumeMcpConnection
            .mockResolvedValueOnce({ ok: false, gone: false, error: null, recentAuth: true })
            .mockResolvedValue({ ok: true, connection: CONN });
        confirmPassword.mockResolvedValue({ status: "ok", token: "pw-token" });
        render(<ConnectedAppsSection />);
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: "Re-enable Claude" }));

        const dialog = await screen.findByRole("dialog");
        await user.type(within(dialog).getByLabelText("Your password"), "secret-pass");
        await user.click(within(dialog).getByRole("button", { name: "Continue" }));

        await waitFor(() =>
            expect(resumeMcpConnection).toHaveBeenLastCalledWith("tok", "c1", "pw-token")
        );
        await waitFor(() => expect(screen.queryByText("Paused")).toBeNull());
    });

    it("stays paused without an error when the password prompt is cancelled", async () => {
        resumeMcpConnection.mockResolvedValue({
            ok: false,
            gone: false,
            error: null,
            recentAuth: true,
        });
        render(<ConnectedAppsSection />);
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: "Re-enable Claude" }));
        const dialog = await screen.findByRole("dialog");
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(resumeMcpConnection).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Couldn't re-enable that app. Try again.")).toBeNull();
        expect(screen.getByText("Paused")).toBeTruthy();
    });

    it("offers no Re-enable on an app that is not paused", async () => {
        listMcpConnections.mockResolvedValue({ connections: [CONN], availableTeams: AVAILABLE });
        render(<ConnectedAppsSection />);
        await screen.findByTestId("connected-app");
        expect(screen.queryByRole("button", { name: "Re-enable Claude" })).toBeNull();
        expect(screen.queryByText("Paused")).toBeNull();
    });
});
