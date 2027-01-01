/**
 * MIP-3427: a new person with no invite gets their own workspace, with no form, and is offered the
 * connect panel once. Everyone else sees the team page as before.
 *
 * Pinned here: the rules (`firstWorkspace.ts`), the service, the team page for each person it must
 * and must not make a workspace for, the AI-app consent page for a person with no team, and the
 * team menu's way back to the team page.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JoinTeam } from "../features/admin/components/joinTeamFrom";
import { OAuthConsentPage } from "../features/admin/components/OAuthConsentPage";
import { joinTeam } from "../features/admin/services/joinTeam";
import { loadMyTeams } from "../features/admin/services/loadMyTeams";
import { startFirstWorkspace } from "../features/admin/services/startFirstWorkspace";
import { acceptInvite, previewInvite } from "../features/admin/services/teamInvite";
import {
    firstWorkspaceName,
    markJustSignedIn,
    shouldStartFirstWorkspace,
} from "../features/admin/utils/firstWorkspace";
import { enFull as en } from "../i18n/locales/en/full";
import { ja } from "../i18n/locales/ja";

const navigate = vi.fn();
let routerState: unknown = null;
vi.mock("react-router-dom", async (importOriginal) => {
    const actual = await importOriginal<typeof import("react-router-dom")>();
    return {
        ...actual,
        useNavigate: () => navigate,
        // The real location, with the history state a test sets (how the app says "came to choose").
        useLocation: () => {
            const real = actual.useLocation();
            return routerState === null ? real : { ...real, state: routerState };
        },
    };
});
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok", setAccessToken: vi.fn() }),
}));
vi.mock("socket.io-client", () => ({
    io: () => ({ on: vi.fn(), off: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }),
}));
vi.mock("../hooks/common/useWebSocket", () => ({ wsJoinTeamHook: vi.fn() }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn(),
    membershipTeams: (teams: unknown[]) => teams,
}));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam: vi.fn() }));
vi.mock("../features/admin/services/startFirstWorkspace", () => ({
    startFirstWorkspace: vi.fn(),
}));
vi.mock("../features/admin/services/teamInvite", () => ({
    previewInvite: vi.fn().mockResolvedValue({ valid: false }),
    acceptInvite: vi.fn().mockResolvedValue({ ok: false }),
}));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
}));
const getConsentContext = vi.fn();
vi.mock("../services/mcpConnections", () => ({
    getConsentContext: (...a: unknown[]) => getConsentContext(...a),
    submitConsentDecision: vi.fn(),
    needsRecentAuth: () => false,
}));

const copy = en.admin.joinTeam;
const CREATED = { kind: "created", team: { teamId: "t9", teamName: "Ana's workspace" } } as const;
const renderIn = (ui: React.ReactElement) =>
    render(
        <CssVarsProvider>
            <MemoryRouter>{ui}</MemoryRouter>
        </CssVarsProvider>
    );

describe("the rules", () => {
    const base = { teams: [], hasPendingInvite: false, choose: false };

    it("ask only when the list loaded empty, nothing waits and the person did not come to choose", () => {
        expect(shouldStartFirstWorkspace(base)).toBe(true);
        expect(shouldStartFirstWorkspace({ ...base, teams: null })).toBe(false); // failed or not loaded
        expect(shouldStartFirstWorkspace({ ...base, teams: [{}] })).toBe(false);
        expect(shouldStartFirstWorkspace({ ...base, hasPendingInvite: true })).toBe(false);
        expect(shouldStartFirstWorkspace({ ...base, choose: true })).toBe(false);
    });

    it("words the name in the person's language, and is safe for odd names", () => {
        const t = en.admin.joinTeam;
        expect(firstWorkspaceName("Ana", t.firstWorkspaceName, t.firstWorkspaceFallback)).toBe(
            "Ana's workspace"
        );
        expect(firstWorkspaceName("山田太郎", ja.admin!.joinTeam!.firstWorkspaceName!, "x")).toBe(
            "山田太郎のワークスペース"
        );
        for (const odd of ["", "   ", null, undefined, "ana@example.com"]) {
            expect(firstWorkspaceName(odd, t.firstWorkspaceName, "My workspace")).toBe(
                "My workspace"
            );
        }
        const long = firstWorkspaceName("x".repeat(500), t.firstWorkspaceName, "My workspace");
        expect(long.length).toBeLessThan(60);
        // An emoji is one character: never cut in half.
        const emoji = firstWorkspaceName("😀".repeat(40), "{name}", "My workspace");
        expect(Array.from(emoji)).toHaveLength(30);
        expect(emoji.includes("\uFFFD")).toBe(false);
    });
});

describe("the team page", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        routerState = null;
        localStorage.clear();
        localStorage.setItem("userId", "u1");
        localStorage.setItem("userName", "Ana");
        vi.mocked(joinTeam).mockResolvedValue({} as never);
        vi.mocked(startFirstWorkspace).mockResolvedValue(CREATED);
        vi.mocked(previewInvite).mockResolvedValue({ valid: false } as never);
        vi.mocked(acceptInvite).mockResolvedValue({ ok: false } as never);
    });

    it("makes a new person a workspace, opens it on the connect panel and never shows the form", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        renderIn(<JoinTeam />);

        // The progress state, never the form.
        expect(await screen.findByText(copy.settingUpWorkspace)).toBeTruthy();
        expect(screen.queryByRole("button", { name: copy.createTeam })).toBeNull();
        expect(screen.queryByRole("button", { name: copy.searchTeam })).toBeNull();

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/first-steps"));
        expect(startFirstWorkspace).toHaveBeenCalledTimes(1);
        expect(vi.mocked(startFirstWorkspace).mock.calls[0][1]).toBe("Ana's workspace");
        expect(localStorage.getItem("teamId")).toBe("t9");
        // The follow-up join is what gives the new team its guide notes, as for any team.
        expect(joinTeam).toHaveBeenCalledWith("tok", "t9", "u1", expect.anything());
    });

    it("keeps a Settings link that waited through sign-in instead of the connect offer", async () => {
        sessionStorage.setItem("genos-pending-return", "/workspace?settings=plan");
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        renderIn(<JoinTeam />);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace?settings=plan"));
    });

    it("asks once, however often the effect runs", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        const { rerender } = renderIn(<JoinTeam />);
        rerender(
            <CssVarsProvider>
                <MemoryRouter>
                    <JoinTeam />
                </MemoryRouter>
            </CssVarsProvider>
        );
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        expect(startFirstWorkspace).toHaveBeenCalledTimes(1);
    });

    it.each([
        [
            "has a team",
            () => vi.mocked(loadMyTeams).mockResolvedValue([{ teamId: "t1", teamName: "Acme" }]),
        ],
        [
            "the team list failed to load",
            () => vi.mocked(loadMyTeams).mockResolvedValue(undefined),
        ],
        [
            "an invite waits",
            () => {
                localStorage.setItem("pendingInviteToken", "inv");
                vi.mocked(loadMyTeams).mockResolvedValue([]);
            },
        ],
        [
            "they came to choose (left a team, join by id)",
            () => {
                routerState = { choose: true };
                vi.mocked(loadMyTeams).mockResolvedValue([]);
            },
        ],
    ])("makes no workspace when %s", async (_why, arrange) => {
        arrange();
        renderIn(<JoinTeam />);

        // Today's team page, with its forms.
        expect(await screen.findByPlaceholderText(copy.teamIdPlaceholder)).toBeTruthy();
        expect(startFirstWorkspace).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
    });

    it("shows nothing but the wait while the list is still loading", async () => {
        const never = new Promise<never>(() => {});
        vi.mocked(loadMyTeams).mockReturnValue(never as never);
        renderIn(<JoinTeam />);

        await act(async () => {});
        expect(screen.queryByRole("button", { name: copy.createTeam })).toBeNull();
        expect(screen.queryByRole("button", { name: copy.searchTeam })).toBeNull();
        expect(startFirstWorkspace).not.toHaveBeenCalled();
    });

    it("falls back to today's team page when the server says no", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        vi.mocked(startFirstWorkspace).mockResolvedValue({ kind: "refused", reason: "invite" });
        renderIn(<JoinTeam />);

        expect(await screen.findByPlaceholderText(copy.teamNamePlaceholder)).toBeTruthy();
        expect(screen.queryByText(copy.startFailed)).toBeNull();
        expect(navigate).not.toHaveBeenCalled();
    });

    it("falls back to today's team page, with the error, when making it fails", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        vi.mocked(startFirstWorkspace).mockResolvedValue({ kind: "failed" });
        renderIn(<JoinTeam />);

        expect(await screen.findByText(copy.startFailed)).toBeTruthy();
        expect(screen.getByPlaceholderText(copy.teamNamePlaceholder)).toBeTruthy();
        fireEvent.change(screen.getByPlaceholderText(copy.teamNamePlaceholder), {
            target: { value: "Acme" },
        });
        expect(screen.getByRole("button", { name: copy.createTeam })).not.toBeDisabled();
    });

    it("lists the workspace instead of a form when it was made but could not be opened", async () => {
        vi.mocked(loadMyTeams)
            .mockResolvedValueOnce([])
            .mockResolvedValue([{ teamId: "t9", teamName: "Ana's workspace", teamEmail: "a@x" }]);
        vi.mocked(joinTeam).mockResolvedValue(undefined);
        renderIn(<JoinTeam />);

        expect(await screen.findByText("Ana's workspace")).toBeTruthy();
        expect(startFirstWorkspace).toHaveBeenCalledTimes(1);
    });
});

describe("signing in with one workspace (MIP-4255)", () => {
    const ONE = [{ teamId: "t1", teamName: "Acme", teamEmail: "a@x" }];
    const TWO = [...ONE, { teamId: "t2", teamName: "Beta", teamEmail: "b@x" }];

    beforeEach(() => {
        vi.resetAllMocks();
        routerState = null;
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("userId", "u1");
        vi.mocked(loadMyTeams).mockResolvedValue(ONE);
        vi.mocked(joinTeam).mockResolvedValue({} as never);
        vi.mocked(previewInvite).mockResolvedValue({ valid: false } as never);
        vi.mocked(acceptInvite).mockResolvedValue({ ok: false } as never);
    });

    it("opens it", async () => {
        markJustSignedIn();
        renderIn(<JoinTeam />);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace"));
        expect(joinTeam).toHaveBeenCalledWith("tok", "t1", "u1", expect.anything());
        expect(localStorage.getItem("teamId")).toBe("t1");
    });

    it("opens it on the Settings tab that waited through sign-in", async () => {
        sessionStorage.setItem("genos-pending-return", "/workspace?settings=plan");
        markJustSignedIn();
        renderIn(<JoinTeam />);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace?settings=plan"));
    });

    it.each([
        ["with two teams", () => vi.mocked(loadMyTeams).mockResolvedValue(TWO), true],
        ["with an invite waiting", () => localStorage.setItem("pendingInviteToken", "inv"), true],
        ["for someone who came to choose", () => (routerState = { choose: true }), true],
        ["on a visit that did not follow a sign-in", () => {}, false],
    ])("leaves the team page %s", async (_why, arrange, signedIn) => {
        arrange();
        if (signedIn) markJustSignedIn();
        renderIn(<JoinTeam />);

        expect(await screen.findByText("Acme")).toBeTruthy();
        expect(navigate).not.toHaveBeenCalled();
        expect(joinTeam).not.toHaveBeenCalled();
    });

    it("shows the page when the workspace cannot be opened, and does not try again", async () => {
        vi.mocked(joinTeam).mockResolvedValue(undefined);
        markJustSignedIn();
        const first = renderIn(<JoinTeam />);

        expect(await screen.findByText("Acme")).toBeTruthy();
        expect(navigate).not.toHaveBeenCalled();
        first.unmount();

        renderIn(<JoinTeam />);
        expect(await screen.findByText("Acme")).toBeTruthy();
        expect(joinTeam).toHaveBeenCalledTimes(1);
    });
});

describe("the AI-app consent page (a person who starts from Claude)", () => {
    const CONTEXT = (teams: { id: string; name: string }[]) => ({
        client: {
            name: "Claude",
            kind: "registered",
            host: "",
            url: "",
            redirectHost: "claude.ai",
        },
        scopes: [{ name: "mcp:read", description: "Read" }],
        teams,
        planAllowed: true,
        existing: null,
    });
    const QUERY =
        "?response_type=code&client_id=abc&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcb&state=xyz" +
        "&scope=mcp%3Aread+mcp%3Awrite+mcp%3Adestructive&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM" +
        "&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example.test%2Fmcp";
    const mountConsent = () =>
        render(
            <CssVarsProvider>
                <MemoryRouter initialEntries={[`/oauth/consent${QUERY}`]}>
                    <OAuthConsentPage />
                </MemoryRouter>
            </CssVarsProvider>
        );

    beforeEach(() => {
        vi.resetAllMocks();
        localStorage.clear();
        localStorage.setItem("isSigningIn", "yes");
        localStorage.setItem("userId", "u1");
        localStorage.setItem("userName", "Ana");
        vi.mocked(joinTeam).mockResolvedValue({} as never);
        vi.mocked(startFirstWorkspace).mockResolvedValue(CREATED);
    });

    it("makes a workspace, then shows the consent with it, instead of 'join a team first'", async () => {
        getConsentContext
            .mockResolvedValueOnce({ ok: true, context: CONTEXT([]) })
            .mockResolvedValueOnce({
                ok: true,
                context: CONTEXT([{ id: "t9", name: "Ana's workspace" }]),
            });
        mountConsent();

        expect(await screen.findByText(copy.settingUpWorkspace)).toBeTruthy();
        expect(await screen.findByText("Ana's workspace")).toBeTruthy();
        expect(screen.queryByText(en.admin.consent.noTeams)).toBeNull();
        expect(startFirstWorkspace).toHaveBeenCalledTimes(1);
        expect(getConsentContext).toHaveBeenCalledTimes(2);
        expect(screen.getByRole("button", { name: en.admin.consent.allow })).not.toBeDisabled();
    });

    it("says a team is needed, as before, when the server refuses (an invited person)", async () => {
        getConsentContext.mockResolvedValue({ ok: true, context: CONTEXT([]) });
        vi.mocked(startFirstWorkspace).mockResolvedValue({ kind: "refused", reason: "invite" });
        mountConsent();

        expect(await screen.findByText(en.admin.consent.noTeams)).toBeTruthy();
        expect(startFirstWorkspace).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: en.admin.consent.allow })).toBeDisabled();
    });

    it("never asks when the person already has a team", async () => {
        getConsentContext.mockResolvedValue({
            ok: true,
            context: CONTEXT([{ id: "t1", name: "Acme" }]),
        });
        mountConsent();

        expect(await screen.findByText("Acme")).toBeTruthy();
        expect(startFirstWorkspace).not.toHaveBeenCalled();
    });
});
