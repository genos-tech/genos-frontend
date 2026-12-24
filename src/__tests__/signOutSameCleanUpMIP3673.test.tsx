/**
 * The team page's Sign out and the invite page's "Sign out and continue" end a session with the
 * same clean-up as the menu's Sign out (MIP-3673). The pending invite stays, so it can continue,
 * and an answer that arrives while the page is signing out puts nothing back.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DatabaseUtils } from "../db/utils/database";
import { AcceptInviteHandler } from "../features/admin/components/AcceptInviteHandler";
import { JoinTeam } from "../features/admin/components/joinTeamFrom";
import { joinTeam } from "../features/admin/services/joinTeam";
import { loadMyTeams } from "../features/admin/services/loadMyTeams";
import { startFirstWorkspace } from "../features/admin/services/startFirstWorkspace";
import { acceptInvite, previewInvite } from "../features/admin/services/teamInvite";
import { useSignOut } from "../hooks/common/useSignOut";
import { enFull as en } from "../i18n/locales/en/full";
import { analytics } from "../services/analytics";
import { clearPrivateProfile, ensurePrivateProfile } from "../services/privateProfileStore";
import { refreshSession } from "../services/refreshSession";
import { writeDraft } from "../utils/editorDraftStorage";

const calls: string[] = [];
const navigate = vi.fn();
const setAccessToken = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigate,
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "tok", setAccessToken }),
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
    previewInvite: vi.fn(),
    acceptInvite: vi.fn(),
}));
vi.mock("../services/analytics", () => ({ analytics: { reset: vi.fn() } }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn(),
}));
vi.mock("../services/refreshSession", () => ({ refreshSession: vi.fn() }));

const wipe = vi.spyOn(DatabaseUtils, "wipeLocalCache");
const signOutLink = en.admin.joinTeam.signOut;

/** What a signed-in browser holds: the session's keys, stored drafts and what else goes. */
const seed = () => {
    localStorage.clear();
    for (const [key, value] of Object.entries({
        isSigningIn: "yes",
        userId: "u1",
        userName: "Ada",
        avatarImgPath: "a.png",
        teamId: "team-1",
        teamName: "Team one",
        tsJoined: "2026-01-01",
        role: "Member",
        locationShared: "true",
        customStatus: "busy",
        lastProjectId: "7",
        lastDMChatId: "3",
        currentMainChatId: "3",
        chatThreadMemory: "{}",
        "genos.deviceId": "dev-1",
        "genos.history.v1.team-1": "[]",
        "spotlight:session:v1:team-1": "{}",
        "genos.unsavedTaskBody.v1.u1.1": "{}",
        "genos.unsavedNoteBody.v1.u1.1": "{}",
        // These outlive a sign-out.
        signInEmail: "ada@example.com",
        pendingInviteToken: "invite-1",
        "genos-theme-preference": "dark",
    })) {
        localStorage.setItem(key, value);
    }
    writeDraft("chat:1", [{ type: "paragraph" }]);
};

/** The storage as it is, without the sign-out's own random mark. */
const storage = () =>
    Object.fromEntries(
        Object.keys(localStorage)
            // The colour-scheme keys are written by the rendering provider, not by a sign-out.
            .filter((key) => key !== "genos.unsavedTaskBody.signOuts" && !key.startsWith("joy-"))
            .sort()
            .map((key) => [key, localStorage.getItem(key)])
    );

const afterMenuSignOut = async () => {
    seed();
    const { result, unmount } = renderHook(() => useSignOut());
    await act(async () => result.current());
    const left = storage();
    unmount();
    vi.clearAllMocks();
    calls.length = 0;
    return left;
};

const deferred = <T,>() => {
    let resolve: (value: T) => void = () => {};
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
};

const renderIn = (ui: React.ReactElement, path = "/") =>
    render(
        <CssVarsProvider>
            <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
        </CssVarsProvider>
    );

const assign = vi.fn((url: string) => calls.push(`assign ${url}`));

const answers = () => {
    navigate.mockImplementation((to: string) => calls.push(`navigate ${to}`));
    setAccessToken.mockImplementation((token) => calls.push(`token ${token}`));
    wipe.mockImplementation(async () => {
        calls.push("wipe");
        return { ok: true, yjsDeleted: 0, yjsLeft: 0 };
    });
    vi.mocked(loadMyTeams).mockResolvedValue([{ teamId: "team-1", teamName: "Team one" }]);
    vi.mocked(previewInvite).mockResolvedValue({
        valid: true,
        status: "existing_account",
        invited_email: "grace@example.com",
    } as never);
    vi.mocked(acceptInvite).mockReturnValue(new Promise(() => {}));
    vi.mocked(ensurePrivateProfile).mockResolvedValue({
        userEmail: "ada@example.com",
    } as never);
    vi.mocked(refreshSession).mockResolvedValue({ kind: "ok", access: "tok" });
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({ ok: true }))
    );
};

beforeEach(() => {
    calls.length = 0;
    vi.clearAllMocks();
    answers();
});
afterEach(() => vi.unstubAllGlobals());

const signOutOnTeamPage = async () => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: signOutLink }));
    });
};

const openMismatch = async () => {
    vi.stubGlobal("location", { origin: "http://localhost", pathname: "/accept-invite", assign });
    renderIn(<AcceptInviteHandler />, "/accept-invite?token=invite-1");
    return screen.findByRole("button", { name: en.admin.acceptInvite.signOutAndContinue });
};

describe("the team page's Sign out", () => {
    it("leaves what the menu's Sign out leaves, then goes to the sign-in page", async () => {
        const expected = await afterMenuSignOut();
        answers();
        seed();
        // No invite here: it would be redeemed on arrival.
        localStorage.removeItem("pendingInviteToken");
        renderIn(<JoinTeam />);
        await act(async () => {});
        calls.length = 0;

        await signOutOnTeamPage();

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/signin"));
        const { pendingInviteToken: _kept, ...rest } = expected;
        expect(storage()).toEqual(rest);
        expect(calls).toEqual(["wipe", "token null", "navigate /signin"]);
        expect(clearPrivateProfile).toHaveBeenCalled();
        expect(analytics.reset).toHaveBeenCalledTimes(1);
    });

    it("clears also when the server cannot be reached", async () => {
        seed();
        localStorage.removeItem("pendingInviteToken");
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => {
                throw new Error("offline");
            })
        );
        vi.spyOn(console, "error").mockImplementation(() => {});
        renderIn(<JoinTeam />);
        await act(async () => {});

        await signOutOnTeamPage();

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/signin"));
        expect(localStorage.getItem("userName")).toBe("");
        expect(wipe).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["accepted", { ok: true, team_id: "team-2", team_name: "Team two" }],
        ["refused", { ok: false, error: "unauthorized" }],
    ])(
        "keeps the invite and writes nothing back when it is %s during the sign-out",
        async (_, r) => {
            seed();
            vi.mocked(ensurePrivateProfile).mockResolvedValue(null);
            const accept = deferred<Awaited<ReturnType<typeof acceptInvite>>>();
            vi.mocked(acceptInvite).mockReturnValue(accept.promise);
            const wiped = deferred<{ ok: boolean; yjsDeleted: number; yjsLeft: number }>();
            wipe.mockReturnValue(wiped.promise);
            renderIn(<JoinTeam />);
            await waitFor(() => expect(acceptInvite).toHaveBeenCalled());

            await signOutOnTeamPage();
            await act(async () => accept.resolve(r as never));
            await act(async () => wiped.resolve({ ok: true, yjsDeleted: 0, yjsLeft: 0 }));

            await waitFor(() => expect(navigate).toHaveBeenCalledWith("/signin"));
            expect(localStorage.getItem("pendingInviteToken")).toBe("invite-1");
            expect(localStorage.getItem("teamId")).toBe("");
            expect(localStorage.getItem("teamName")).toBe("");
            expect(navigate).not.toHaveBeenCalledWith("/workspace");
        }
    );

    it("accepts no invite once Sign out was pressed", async () => {
        seed();
        const preview = deferred<Awaited<ReturnType<typeof previewInvite>>>();
        vi.mocked(previewInvite).mockReturnValue(preview.promise);
        vi.mocked(ensurePrivateProfile).mockResolvedValue(null);
        renderIn(<JoinTeam />);
        await act(async () => {});

        await signOutOnTeamPage();
        await act(async () =>
            preview.resolve({ valid: true, invited_email: "ada@example.com" } as never)
        );

        expect(acceptInvite).not.toHaveBeenCalled();
        expect(localStorage.getItem("pendingInviteToken")).toBe("invite-1");
    });

    it("writes no team back when a workspace move answers during the sign-out", async () => {
        seed();
        localStorage.removeItem("pendingInviteToken");
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        const made = deferred<Awaited<ReturnType<typeof startFirstWorkspace>>>();
        vi.mocked(startFirstWorkspace).mockReturnValue(made.promise);
        vi.mocked(joinTeam).mockResolvedValue({} as never);
        const wiped = deferred<{ ok: boolean; yjsDeleted: number; yjsLeft: number }>();
        wipe.mockReturnValue(wiped.promise);
        renderIn(<JoinTeam />);
        await waitFor(() => expect(startFirstWorkspace).toHaveBeenCalled());

        await signOutOnTeamPage();
        await act(async () =>
            made.resolve({ kind: "created", team: { teamId: "t9", teamName: "Nine" } } as never)
        );
        await act(async () => wiped.resolve({ ok: true, yjsDeleted: 0, yjsLeft: 0 }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/signin"));
        expect(localStorage.getItem("teamId")).toBe("");
        expect(localStorage.getItem("teamName")).toBe("");
        expect(navigate).toHaveBeenCalledTimes(1);
    });
});

describe("the invite page's Sign out and continue", () => {
    it("leaves what the menu's Sign out leaves, the invite included, then reloads", async () => {
        const expected = await afterMenuSignOut();
        answers();
        seed();
        const button = await openMismatch();
        calls.length = 0;

        await act(async () => {
            fireEvent.click(button);
        });

        await waitFor(() => expect(assign).toHaveBeenCalled());
        expect(storage()).toEqual(expected);
        expect(localStorage.getItem("pendingInviteToken")).toBe("invite-1");
        expect(calls).toEqual(["wipe", "token null", "assign /accept-invite?token=invite-1"]);
        expect(analytics.reset).toHaveBeenCalledTimes(1);
    });

    it("waits for the local cache to be cleared before it reloads", async () => {
        seed();
        const wiped = deferred<{ ok: boolean; yjsDeleted: number; yjsLeft: number }>();
        wipe.mockReturnValue(wiped.promise);
        const button = await openMismatch();

        await act(async () => {
            fireEvent.click(button);
        });
        expect(assign).not.toHaveBeenCalled();

        await act(async () => wiped.resolve({ ok: true, yjsDeleted: 0, yjsLeft: 0 }));
        expect(assign).toHaveBeenCalledTimes(1);
    });
});
