/**
 * MIP-2773: sign in → join team → workspace never looks stuck. The clicked control stays busy
 * until the next screen commits, cannot be pressed twice, and any failure ends the wait.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JoinTeam } from "../features/admin/components/joinTeamFrom";
import { SignInForm } from "../features/admin/components/SignInForm";
import { joinTeam } from "../features/admin/services/joinTeam";
import { loadMyTeams } from "../features/admin/services/loadMyTeams";
import { signIn } from "../features/admin/services/signin";
import { acceptInvite, previewInvite } from "../features/admin/services/teamInvite";
import { enFull as en } from "../i18n/locales/en/full";

const navigate = vi.fn();
// Someone who came to choose (MIP-3427): no workspace is made for them.
vi.mock("react-router-dom", () => ({
    useNavigate: () => navigate,
    useLocation: () => ({ state: { choose: true } }),
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "tok", setAccessToken: vi.fn() }),
}));
vi.mock("socket.io-client", () => ({
    io: () => ({ on: vi.fn(), off: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }),
}));
vi.mock("../hooks/common/useWebSocket", () => ({ wsJoinTeamHook: vi.fn() }));
vi.mock("../features/admin/services/signin", () => ({ signIn: vi.fn() }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn(),
    membershipTeams: (teams: unknown[] | undefined) => teams ?? [],
}));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam: vi.fn() }));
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

const TEAMS = [
    { teamId: "t1", teamName: "Acme", teamEmail: "a@x" },
    { teamId: "t2", teamName: "Beta", teamEmail: "b@x" },
];
const copy = en.admin.joinTeam;

const renderIn = (ui: React.ReactElement) => render(<CssVarsProvider>{ui}</CssVarsProvider>);

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
});

describe("sign in", () => {
    const fill = () => {
        renderIn(<SignInForm />);
        const c = en.admin.auth.signIn;
        fireEvent.change(screen.getByPlaceholderText(c.emailPlaceholder), {
            target: { value: "pat@example.com" },
        });
        fireEvent.change(screen.getByPlaceholderText(c.passwordPlaceholder), {
            target: { value: "pw" },
        });
        return screen.getByRole("button", { name: new RegExp(`${c.submit}$`) });
    };

    it("is busy from the click, sends once, and stays busy after success", async () => {
        const answer = deferred<Awaited<ReturnType<typeof signIn>>>();
        vi.mocked(signIn).mockReturnValue(answer.promise);
        const button = fill();
        const form = button.closest("form")!;

        fireEvent.submit(form);
        fireEvent.submit(form); // Enter pressed twice

        expect(button).toBeDisabled();
        expect(form).toHaveAttribute("aria-busy", "true");
        expect(screen.getByRole("progressbar")).toBeTruthy();
        expect(signIn).toHaveBeenCalledTimes(1);

        await act(async () => {
            answer.resolve({ access: "a", user_id: "u1" } as never);
        });
        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/jointeam"));
        expect(button).toBeDisabled();
    });

    it("lets go when the attempt fails", async () => {
        vi.mocked(signIn).mockResolvedValue(undefined);
        const button = fill();

        fireEvent.click(button);

        await waitFor(() => expect(button).not.toBeDisabled());
        expect(screen.queryByRole("progressbar")).toBeNull();
        expect(navigate).not.toHaveBeenCalled();
    });
});

describe("join team", () => {
    const mount = () => {
        localStorage.setItem("userId", "u1");
        return renderIn(<JoinTeam />);
    };
    // Each row's accessible name is its tooltip (the team's address), so find it by its words.
    const row = (name: string) => screen.getByText(name).closest('[role="button"]')!;

    it("shows the card with skeleton rows while the teams load", async () => {
        const answer = deferred<unknown>();
        vi.mocked(loadMyTeams).mockReturnValue(answer.promise as never);
        mount();

        expect(screen.getByText(copy.yourTeams)).toBeTruthy();
        expect(document.querySelector('[data-skeleton="rows"]')).toBeTruthy();

        await act(async () => answer.resolve(TEAMS));
        expect(document.querySelector('[data-skeleton="rows"]')).toBeNull();
        expect(row("Acme")).toBeTruthy();
    });

    it("drops the card when there are no teams", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        mount();
        await waitFor(() => expect(screen.queryByText(copy.yourTeams)).toBeNull());
    });

    it("spins on the picked row, locks the others and joins once", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue(TEAMS);
        const answer = deferred<unknown>();
        vi.mocked(joinTeam).mockReturnValue(answer.promise as never);
        mount();
        await waitFor(() => row("Acme"));

        fireEvent.click(row("Acme"));
        fireEvent.click(row("Acme"));
        fireEvent.click(row("Beta"));

        expect(joinTeam).toHaveBeenCalledTimes(1);
        expect(row("Acme").querySelector('[role="progressbar"]')).toBeTruthy();
        expect(row("Beta")).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByRole("button", { name: copy.createTeam })).toBeDisabled();

        await act(async () => answer.resolve({}));
        expect(navigate).toHaveBeenCalledWith("/workspace");
        expect(row("Beta")).toHaveAttribute("aria-disabled", "true");
    });

    it("re-enables the rows when the join fails", async () => {
        vi.mocked(loadMyTeams).mockResolvedValue(TEAMS);
        vi.mocked(joinTeam).mockResolvedValue(undefined);
        mount();
        await waitFor(() => row("Acme"));

        fireEvent.click(row("Acme"));

        await waitFor(() => expect(row("Beta")).not.toHaveAttribute("aria-disabled", "true"));
        expect(screen.queryByRole("progressbar")).toBeNull();
    });

    it("says it is joining instead of offering the picker while an invite is redeemed", async () => {
        localStorage.setItem("pendingInviteToken", "inv");
        vi.mocked(loadMyTeams).mockResolvedValue(TEAMS);
        vi.mocked(previewInvite).mockResolvedValue({ valid: false } as never);
        const answer = deferred<unknown>();
        vi.mocked(acceptInvite).mockReturnValue(answer.promise as never);
        mount();

        await waitFor(() => expect(acceptInvite).toHaveBeenCalled());
        expect(screen.getByText(copy.joiningTeam)).toBeTruthy();
        expect(screen.queryByText(copy.yourTeams)).toBeNull();

        await act(async () => answer.resolve({ ok: false }));
        expect(screen.queryByText(copy.joiningTeam)).toBeNull();
        expect(screen.getByText(copy.yourTeams)).toBeTruthy();
    });
});
