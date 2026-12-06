/**
 * Three admin effects read values that change on every render (a roster refresh hands over a
 * new `myself` / `user` object, a socket factory and a translation object are re-created).
 * They must keep running only when their real trigger changes.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JoinTeam } from "../features/admin/components/joinTeamFrom";
import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
import { UserProfileRole } from "../features/admin/components/modals/sub/UserProfileRole";
import { loadTeamMemberInfo } from "../features/admin/services/loadTeamMemberInfo";
import { I18nContext } from "../i18n/i18nContext";
import { en } from "../i18n/locales/en";
import type { Messages } from "../i18n/types";
import type { UserProps } from "../types/admin";

const ioMock = vi.hoisted(() => vi.fn());
const disconnect = vi.hoisted(() => vi.fn());

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok", setAccessToken: vi.fn() }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("socket.io-client", () => ({ io: ioMock }));
vi.mock("../hooks/common/useWebSocket", () => ({ wsJoinTeamHook: vi.fn() }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn().mockResolvedValue([]),
    membershipTeams: (teams: unknown[]) => teams,
}));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam: vi.fn() }));
vi.mock("../features/admin/services/createTeam", () => ({ createTeam: vi.fn() }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
}));
vi.mock("../features/admin/services/loadTeamMemberInfo", () => ({
    loadTeamMemberInfo: vi.fn(),
}));
vi.mock("../db/repositories/user", () => ({
    UserRepository: vi.fn(() => ({ saveUser: vi.fn().mockResolvedValue(true) })),
}));

const makeUser = (over: Partial<UserProps> = {}): UserProps => ({
    teamId: "team-1",
    teamName: "Team One",
    userId: "user-1",
    userName: "Alice",
    userEmail: "alice@example.com",
    tsLastSeen: "",
    tsJoined: "",
    customStatus: "",
    avatarImgPath: "",
    isOfflineForced: "false",
    role: "",
    ...over,
});

describe("JoinTeam: one socket per token", () => {
    beforeEach(() => {
        ioMock.mockReset();
        disconnect.mockReset();
        ioMock.mockImplementation(() => ({
            on: vi.fn(),
            off: vi.fn(),
            emit: vi.fn(),
            disconnect,
        }));
        localStorage.setItem("userId", "u1");
    });

    it("typing in the form re-renders without opening or closing a socket", () => {
        render(
            <MemoryRouter>
                <CssVarsProvider>
                    <JoinTeam />
                </CssVarsProvider>
            </MemoryRouter>
        );
        expect(ioMock).toHaveBeenCalledTimes(1);
        fireEvent.change(screen.getByPlaceholderText(en.admin.joinTeam.teamNamePlaceholder), {
            target: { value: "Acme" },
        });
        expect(ioMock).toHaveBeenCalledTimes(1);
        expect(disconnect).not.toHaveBeenCalled();
    });
});

describe("UserProfile: the fresh-row fetch is not restarted by new objects", () => {
    beforeEach(() => {
        vi.mocked(loadTeamMemberInfo).mockReset();
        vi.mocked(loadTeamMemberInfo).mockResolvedValue(undefined as never);
    });

    const ui = (props: { myself: UserProps; user: UserProps; isYou?: boolean }) => (
        <MemoryRouter>
            <CssVarsProvider>
                <UserProfile
                    isYou={props.isYou ?? false}
                    myself={props.myself}
                    setMyself={vi.fn()}
                    setOpenUserProfile={vi.fn()}
                    socket={null}
                    useCM={{} as never}
                    user={props.user}
                    useUISM={{} as never}
                    openUserProfile
                />
            </CssVarsProvider>
        </MemoryRouter>
    );

    it("a roster refresh (new objects, same ids) does not fetch again, and the fetch used the first myself", async () => {
        const me = makeUser({ userId: "me", userName: "Me" });
        const { rerender } = render(ui({ myself: me, user: makeUser() }));
        await waitFor(() => expect(loadTeamMemberInfo).toHaveBeenCalledTimes(1));
        rerender(ui({ myself: { ...me }, user: makeUser({ customStatus: "busy" }) }));
        rerender(ui({ myself: { ...me }, user: makeUser({ customStatus: "away" }) }));
        expect(loadTeamMemberInfo).toHaveBeenCalledTimes(1);
        expect(vi.mocked(loadTeamMemberInfo).mock.calls[0][1]).toBe("user-1");
    });

    it("flipping isYou swaps whose card is shown", async () => {
        const me = makeUser({ userId: "me", userName: "Me" });
        const other = makeUser({ userName: "Alice" });
        const { rerender } = render(ui({ myself: me, user: other }));
        expect(await screen.findAllByText(/Alice/)).not.toHaveLength(0);
        rerender(ui({ myself: me, user: other, isYou: true }));
        await waitFor(() => expect(screen.queryAllByText(/^Alice$/)).toHaveLength(0));
    });
});

    const messages = (notSet: string): Messages => ({
    const messages = (notSet: string): Messages => ({
        admin: { ...en.admin, role: { ...en.admin.role, notSet: notSet as never } },
        admin: { ...en.admin, role: { ...en.admin.role, notSet } },
    });
    const otherUser = makeUser({ userId: "other" });
    const ui = (t: Messages, myself: UserProps) => (
        <I18nContext.Provider value={{ t, locale: "en", setLocale: () => {} }}>
            <CssVarsProvider>
                <UserProfileRole myself={myself} setMyself={vi.fn()} user={otherUser} />
            </CssVarsProvider>
        </I18nContext.Provider>
    );

    it("keeps the text it computed when `t` or `myself` is replaced", () => {
        const me = makeUser({ userId: "me" });
        const { rerender } = render(ui(messages("not set one"), me));
        expect(screen.getByText("not set one")).toBeTruthy();
        rerender(ui(messages("NOT SET TWO"), { ...me }));
        expect(screen.getByText("not set one")).toBeTruthy();
    });
});
