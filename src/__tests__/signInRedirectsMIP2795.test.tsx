/**
 * MIP-2795: two redirects that could be lost around sign-in.
 */
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthContext } from "../context/authState";
import { DatabaseUtils } from "../db/utils";
import { GuestGuard } from "../features/admin/authGuard";
import { JoinTeam } from "../features/admin/components/joinTeamFrom";
import { SignInForm } from "../features/admin/components/SignInForm";
import { signIn } from "../features/admin/services/signin";
import { acceptInvite, previewInvite } from "../features/admin/services/teamInvite";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("socket.io-client", () => ({
    io: () => ({ on: vi.fn(), off: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }),
}));
vi.mock("../hooks/common/useWebSocket", () => ({ wsJoinTeamHook: vi.fn() }));
vi.mock("../features/admin/services/signin", () => ({ signIn: vi.fn() }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn().mockResolvedValue([]),
    membershipTeams: (teams: unknown[] | undefined) => teams ?? [],
}));
vi.mock("../features/admin/services/teamInvite", () => ({
    previewInvite: vi.fn(),
    acceptInvite: vi.fn(),
}));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
    noteAccountMark: vi.fn(),
    privateProfileFromWire: vi.fn(),
    setPrivateProfile: vi.fn(),
}));

const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
};

let changeToken: (token: string | null) => void;
const App = ({ token, path }: { token: string | null; path: string }) => {
    const [accessToken, setAccessToken] = useState(token);
    changeToken = setAccessToken;
    return (
        <CssVarsProvider>
            <AuthContext.Provider value={{ accessToken, setAccessToken }}>
                <MemoryRouter initialEntries={[path]}>
                    <Routes>
                        <Route element={<GuestGuard />}>
                            <Route element={<SignInForm />} path="/signin" />
                        </Route>
                        <Route element={<JoinTeam />} path="/jointeam" />
                        <Route element={<p>workspace screen</p>} path="/workspace" />
                    </Routes>
                </MemoryRouter>
            </AuthContext.Provider>
        </CssVarsProvider>
    );
};

beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("signing in as a different user", () => {
    it("does not leave the form until the previous user's caches are cleared", async () => {
        localStorage.setItem("userId", "someone-else");
        // The previous user had a team: the guard would send straight to the workspace.
        const cleared = deferred<boolean>();
        const clear = vi
            .spyOn(DatabaseUtils, "clearTeamScopedStores")
            .mockReturnValue(cleared.promise);
        vi.mocked(signIn).mockImplementation(async () => {
            localStorage.setItem("teamId", "old-team");
            return { access: "a", user_id: "u1" } as never;
        });
        render(<App path="/signin" token={null} />);
        const c = en.admin.auth.signIn;
        const email = await screen.findByPlaceholderText(c.emailPlaceholder);

        fireEvent.change(email, { target: { value: "pat@example.com" } });
        fireEvent.change(screen.getByPlaceholderText(c.passwordPlaceholder), {
            target: { value: "pw" },
        });
        await act(async () => {
            fireEvent.submit(email.closest("form")!);
        });

        expect(clear).toHaveBeenCalled();
        expect(screen.queryByText("workspace screen")).toBeNull();
        expect(screen.getByPlaceholderText(c.emailPlaceholder)).toBeTruthy();
        expect(localStorage.getItem("isSigningIn")).not.toBe("yes");

        await act(async () => cleared.resolve(true));
        expect(localStorage.getItem("isSigningIn")).toBe("yes");
        expect(localStorage.getItem("userId")).toBe("u1");
    });
});

describe("an invite redeemed while the access token is renewed", () => {
    it("still lands in the workspace and drops the stored invite", async () => {
        localStorage.setItem("userId", "u1");
        localStorage.setItem("pendingInviteToken", "inv");
        vi.mocked(previewInvite).mockResolvedValue({ valid: false } as never);
        const answer = deferred<Awaited<ReturnType<typeof acceptInvite>>>();
        vi.mocked(acceptInvite).mockReturnValue(answer.promise);
        render(<App path="/jointeam" token="first" />);
        await waitFor(() => expect(acceptInvite).toHaveBeenCalled());

        await act(async () => changeToken("renewed"));
        await act(async () => answer.resolve({ ok: true, team_id: "t9", team_name: "Nine" }));

        expect(await screen.findByText("workspace screen")).toBeTruthy();
        expect(localStorage.getItem("pendingInviteToken")).toBeNull();
        expect(localStorage.getItem("teamId")).toBe("t9");
        expect(acceptInvite).toHaveBeenCalledTimes(1);
    });
});
