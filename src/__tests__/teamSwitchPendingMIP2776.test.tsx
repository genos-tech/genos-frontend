/** MIP-2776: a team switch and the team menu answer at once. */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TeamDropdown } from "../features/admin/components/teamDropdown";
import { resetTeamListCacheForTests } from "../features/admin/services/teamListCache";
import { useAppInitialization } from "../hooks/common/useAppInitialization";
import { enFull as en } from "../i18n/locales/en/full";
import { isPending, resetPendingForTests } from "../services/pending/pendingStore";
import type { UserProps } from "../types/admin";

vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => vi.fn(),
}));
const h = vi.hoisted(() => ({
    loadMyTeams: vi.fn(),
    useMyself: vi.fn(),
    clearTeamScopedStores: vi.fn(),
    setIsLoading: vi.fn(),
    isTeamWipePending: vi.fn(),
}));

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: (...a: unknown[]) => h.loadMyTeams(...a),
    membershipTeams: (x: unknown[]) => x,
}));
vi.mock("../features/admin/components/modals/ModalTeamProfile", () => ({
    ModalTeamProfile: () => <div>real team profile</div>,
}));
vi.mock("../hooks/common/useAuth", () => ({ useMyself: h.useMyself }));
vi.mock("../hooks/common/useMentionGroups", () => ({ useMentionGroups: () => ({}) }));
vi.mock("../hooks/common/useTeamEmoji", () => ({ useTeamEmoji: () => ({}) }));
vi.mock("../hooks/common/useTeamManagement", () => ({
    useTeamManagement: () => ({ currentTeamId: "", setCurrentTeamId: vi.fn() }),
}));
vi.mock("../hooks/common/useUIStateManagement", () => ({
    useUIStateManagement: () => ({ setIsLoading: h.setIsLoading }),
}));
vi.mock("../db/config/schema", () => ({ initDB: vi.fn() }));
vi.mock("../db/utils/database", () => ({
    DatabaseUtils: { clearTeamScopedStores: h.clearTeamScopedStores },
}));
vi.mock("../services/hydrationState", () => ({
    clearTeamHydrated: vi.fn(),
    clearTeamWipePending: vi.fn(),
    isTeamWipePending: () => h.isTeamWipePending(),
    markTeamWipePending: vi.fn(),
}));
vi.mock("../services/syncStatus", () => ({ syncStatus: { reset: vi.fn() } }));

const TEAMS = [
    { teamId: "t1", teamName: "Alpha" },
    { teamId: "t2", teamName: "Beta" },
];
const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
};

beforeEach(() => {
    vi.resetAllMocks();
    resetTeamListCacheForTests();
    resetPendingForTests();
});

describe("switching team", () => {
    const user = (teamId: string) => ({ userId: "u1", teamId }) as UserProps;

    it("says so at once and until the old team's cache is gone", async () => {
        h.useMyself.mockReturnValue({ myself: user("t1"), setMyself: vi.fn() });
        const { result, rerender } = renderHook(() => useAppInitialization());
        expect(result.current.isSwitchingTeam).toBe(false);
        h.setIsLoading.mockClear();

        const wipe = deferred<void>();
        h.clearTeamScopedStores.mockReturnValue(wipe.promise);
        h.useMyself.mockReturnValue({ myself: user("t2"), setMyself: vi.fn() });
        rerender();

        expect(result.current.isSwitchingTeam).toBe(true);
        expect(h.setIsLoading).not.toHaveBeenCalled();

        await act(async () => wipe.resolve());
        expect(result.current.isSwitchingTeam).toBe(false);
        expect(h.setIsLoading).toHaveBeenCalledWith(true);
    });
});

describe("a slow or repeated switch (MIP-2800)", () => {
    const user = (teamId: string) => ({ userId: "u1", teamId }) as UserProps;
    const start = () => {
        h.useMyself.mockReturnValue({ myself: user("t1"), setMyself: vi.fn() });
        const hook = renderHook(() => useAppInitialization());
        h.setIsLoading.mockClear();
        return hook;
    };
    const switchTo = (hook: ReturnType<typeof start>, teamId: string) => {
        const wipe = deferred<void>();
        h.clearTeamScopedStores.mockReturnValue(wipe.promise);
        h.useMyself.mockReturnValue({ myself: user(teamId), setMyself: vi.fn() });
        hook.rerender();
        return wipe;
    };

    it("keeps the screen past the ceiling and says it has stalled", async () => {
        vi.useFakeTimers();
        const hook = start();
        const wipe = switchTo(hook, "t2");

        act(() => void vi.advanceTimersByTime(60_000));
        expect(hook.result.current.isSwitchingTeam).toBe(true);
        expect(hook.result.current.isSwitchStalled).toBe(true);
        expect(h.setIsLoading).not.toHaveBeenCalled();

        await act(async () => wipe.resolve());
        expect(hook.result.current.isSwitchingTeam).toBe(false);
        expect(hook.result.current.isSwitchStalled).toBe(false);
        vi.useRealTimers();
    });

    it.each(["t3", "t1"])(
        "waits for the latest wipe after a second switch to %s",
        async (next) => {
            const hook = start();
            const first = switchTo(hook, "t2");
            const second = switchTo(hook, next);

            await act(async () => first.resolve());
            expect(hook.result.current.isSwitchingTeam).toBe(true);
            expect(h.setIsLoading).not.toHaveBeenCalled();

            await act(async () => second.resolve());
            expect(hook.result.current.isSwitchingTeam).toBe(false);
            expect(h.setIsLoading).toHaveBeenCalledTimes(1);
        }
    );
});

describe("a boot after a reload cut a wipe short (MIP-2800)", () => {
    it("wipes before the team loads", async () => {
        h.isTeamWipePending.mockReturnValue(true);
        const wipe = deferred<void>();
        h.clearTeamScopedStores.mockReturnValue(wipe.promise);
        h.useMyself.mockReturnValue({
            myself: { userId: "u1", teamId: "t2" },
            setMyself: vi.fn(),
        });
        const { result } = renderHook(() => useAppInitialization());

        expect(result.current.isSwitchingTeam).toBe(true);
        expect(h.setIsLoading).not.toHaveBeenCalled();
        await act(async () => wipe.resolve());
        expect(h.setIsLoading).toHaveBeenCalledWith(true);
    });
});

describe("the team menu", () => {
    const mount = () =>
        render(
            <CssVarsProvider>
                <TeamDropdown
                    myself={{ teamName: "Alpha", teamId: "t1", userId: "u" } as never}
                    setAvatarUserId={() => {}}
                    setMyself={() => {}}
                    setOpenUserProfile={() => {}}
                    socket={null}
                    useCM={{} as never}
                    useTEM={{ currentTeam: { teamName: "Alpha" } } as never}
                    useUISM={{} as never}
                />
            </CssVarsProvider>
        );
    const openMenu = () => fireEvent.click(screen.getByRole("button", { name: /team menu/i }));

    it("shows skeleton rows, never a count of 0, then remembers the list", async () => {
        const answer = deferred<unknown>();
        h.loadMyTeams.mockReturnValue(answer.promise);
        const first = mount();
        openMenu();

        expect(document.querySelector('[data-skeleton="rows"]')).toBeTruthy();
        expect(screen.queryByText(/\(0\)/)).toBeNull();
        await act(async () => answer.resolve(TEAMS));
        expect(screen.getByText("Beta")).toBeTruthy();

        first.unmount();
        h.loadMyTeams.mockReturnValue(new Promise(() => {}));
        mount();
        openMenu();
        expect(screen.getByText("Beta")).toBeTruthy();
        expect(document.querySelector('[data-skeleton="rows"]')).toBeNull();
    });

    it("stands a frame in for the team profile while it is fetched", async () => {
        h.loadMyTeams.mockResolvedValue(TEAMS);
        mount();
        await act(async () => openMenu());
        const answer = deferred<unknown>();
        h.loadMyTeams.mockReturnValue(answer.promise);

        fireEvent.click(screen.getByText(en.admin.teamDropdown.showTeamProfile));

        expect(isPending()).toBe(true);
        expect(await screen.findByRole("dialog")).toBeTruthy();
        await act(async () => answer.resolve(TEAMS));
        expect(screen.getByText("real team profile")).toBeTruthy();
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(isPending()).toBe(false);
    });
});
