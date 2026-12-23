/**
 * MIP-3476: a join request or an "Add them" that the server refuses says so where the button was
 * pressed, and a dialog never waits for ever.
 *
 * MIP-3480: the "request sent" notice is filed by genos-sockets, so the web app files none.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NonMemberMentionSnackbar } from "../components/layout/NonMemberMentionSnackbar";
import { JoinTeam } from "../features/admin/components/joinTeamFrom";
import { findTeam } from "../features/admin/services/findTeam";
import { loadMyTeams } from "../features/admin/services/loadMyTeams";
import { ModalJoinGM } from "../features/chat/components/modals/ModalJoinGM";
import { grantTeamFolderMembers } from "../features/notes/team-notes/services/teamNoteFolderMembers";
import { ModalJoinProject } from "../features/tasks/components/modals/ModalJoinProject";
import { enFull as en } from "../i18n/locales/en/full";
import {
    addMembersToGMWithNotice,
    addMembersToProjectWithNotice,
} from "../services/addMembersWithNotice";
import { notifyNonMemberMentions } from "../services/nonMemberMentionBus";
import { JOIN_ANSWER_TIMEOUT_MS } from "../services/sendJoinRequest";

/** A socket that records what was emitted and lets a test answer it. */
const socket = vi.hoisted(() => {
    const listeners = new Map<string, Set<(data?: unknown) => void>>();
    const emits: { event: string; ack?: () => unknown }[] = [];
    return {
        connected: true,
        listeners,
        emits,
        on: (name: string, fn: (data?: unknown) => void) => {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name)!.add(fn);
        },
        off: (name: string, fn?: (data?: unknown) => void) => {
            if (fn) listeners.get(name)?.delete(fn);
        },
        emit: (event: string, _payload: unknown, ack?: () => unknown) => {
            emits.push({ event, ack });
        },
        disconnect: () => {},
        receive: (name: string, data?: unknown) => listeners.get(name)?.forEach((fn) => fn(data)),
        listening: () => [...listeners.values()].reduce((n, set) => n + set.size, 0),
    };
});

vi.mock("react-router-dom", () => ({
    useNavigate: () => vi.fn(),
    useLocation: () => ({ state: { choose: true } }),
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "tok", setAccessToken: vi.fn() }),
}));
vi.mock("socket.io-client", () => ({ io: () => socket }));
vi.mock("../hooks/common/useWebSocket", () => ({ wsJoinTeamHook: vi.fn() }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn(),
    membershipTeams: (teams: unknown[] | undefined) => teams ?? [],
}));
vi.mock("../features/admin/services/findTeam", () => ({ findTeam: vi.fn() }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
    noteAccountMark: vi.fn(),
    privateProfileFromWire: vi.fn(),
    setPrivateProfile: vi.fn(),
}));
vi.mock("../services/addMembersWithNotice", () => ({
    addMembersToGMWithNotice: vi.fn(),
    addMembersToProjectWithNotice: vi.fn(),
}));
vi.mock("../features/notes/team-notes/services/teamNoteFolderMembers", () => ({
    grantTeamFolderMembers: vi.fn(),
}));

const SEND_FAILED = en.common.profileEdit.claimError;
const ADD_FAILED = en.chat.errors.addMembersFailed;
const myself = { userId: "u1", teamId: "t1" } as never;
const renderIn = (ui: React.ReactElement) => render(<CssVarsProvider>{ui}</CssVarsProvider>);
const flush = () => act(async () => {});
const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });

beforeEach(() => {
    vi.clearAllMocks();
    socket.listeners.clear();
    socket.emits.length = 0;
    socket.connected = true;
    localStorage.clear();
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const click = async (name: string | RegExp) => {
    fireEvent.click(screen.getByRole("button", { name }));
    await flush();
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });

const dialogs = [
    {
        kind: "group chat",
        send: en.chat.modals.joinGM.sendRequest,
        element: (close: () => void, id: number) => (
            <ModalJoinGM
                openJoinGM={{ flag: true, chatId: `c${id}`, chatName: "Design" }}
                setOpenJoinGM={close}
                socket={socket as never}
            />
        ),
    },
    {
        kind: "project",
        send: en.tasks.modals.joinProject.sendButton,
        element: (close: () => void, id: number) => (
            <ModalJoinProject
                myself={myself}
                setOpenJoinProject={close}
                socket={socket as never}
                usePM={{} as never}
                openJoinProject={{
                    flag: true,
                    projectId: id,
                    projectName: "Atlas",
                    isPrivate: true,
                    systemUserId: "",
                }}
            />
        ),
    },
];

describe.each(dialogs)("the $kind join dialog", ({ send, element }) => {
    const name = new RegExp(send);
    const mount = (close: () => void) => renderIn(element(close, 1));

    it("is ready for another one while the first is still unanswered", async () => {
        const view = mount(vi.fn());
        await click(name);

        view.rerender(<CssVarsProvider>{element(vi.fn(), 2)}</CssVarsProvider>);
        await flush();

        expect(button(name)).not.toBeDisabled();
        await click(name);
        expect(socket.emits).toHaveLength(2);
    });

    it("stays open and says so when the request is refused", async () => {
        const close = vi.fn();
        mount(close);
        await click(name);
        expect(button(name)).toBeDisabled();

        await act(async () => socket.receive("request_error", { message: "server words" }));

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(screen.queryByText("server words")).toBeNull();
        expect(close).not.toHaveBeenCalled();
        expect(button(name)).not.toBeDisabled();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(socket.listening()).toBe(0);
    });

    it("closes on the acknowledgement and files no notice of its own", async () => {
        const close = vi.fn();
        mount(close);
        await click(name);
        expect(close).not.toHaveBeenCalled();

        await act(async () => void socket.emits[0].ack!());

        expect(close).toHaveBeenCalledTimes(1);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(screen.queryByText(SEND_FAILED)).toBeNull();
        expect(socket.listening()).toBe(0);
    });

    it("stops waiting when the server answers nothing", async () => {
        vi.useFakeTimers();
        const close = vi.fn();
        mount(close);
        await click(name);

        await act(async () => vi.advanceTimersByTimeAsync(JOIN_ANSWER_TIMEOUT_MS));

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(button(name)).not.toBeDisabled();
        expect(close).not.toHaveBeenCalled();
    });

    it("does not take an acknowledgement after a sign-in refusal as sent", async () => {
        const close = vi.fn();
        mount(close);
        await click(name);

        await act(async () => {
            socket.receive("auth_error", { message: "no" });
            socket.emits[0].ack!();
        });

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();
    });

    it("says so at once, and queues nothing, while disconnected", async () => {
        socket.connected = false;
        mount(vi.fn());
        await click(name);

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(socket.emits).toHaveLength(0);
    });

    it("files no notice for a sign-in refusal that arrives after the wait ended", async () => {
        vi.useFakeTimers();
        const close = vi.fn();
        mount(close);
        await click(name);
        await act(async () => vi.advanceTimersByTimeAsync(JOIN_ANSWER_TIMEOUT_MS));

        await act(async () => {
            socket.receive("auth_error", { message: "no" });
            socket.emits[0].ack!();
        });

        expect(fetchMock).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();
    });

    it("ignores a refusal that names another inbox card", async () => {
        mount(vi.fn());
        await click(name);

        await act(async () => socket.receive("request_error", { itemId: 7 }));

        expect(screen.queryByText(SEND_FAILED)).toBeNull();
        expect(button(name)).toBeDisabled();
    });
});

describe("the team join request", () => {
    const copy = en.admin.joinTeam;
    const ask = async () => {
        localStorage.setItem("userId", "u1");
        localStorage.setItem("userName", "Pat");
        vi.mocked(loadMyTeams).mockResolvedValue([]);
        vi.mocked(findTeam).mockResolvedValue({
            exist: true,
            teamDetails: { teamId: "t2", teamName: "Beta", teamEmail: "b@x" },
        } as never);
        renderIn(<JoinTeam />);
        await flush();
        fireEvent.change(screen.getByPlaceholderText(copy.teamIdPlaceholder), {
            target: { value: "t2" },
        });
        await click(copy.searchTeam);
        await click(copy.requestToJoin);
    };

    it("shows no sent notice and says it failed when refused", async () => {
        await ask();
        expect(screen.queryByText(copy.joinRequestSent)).toBeNull();

        await act(async () => socket.receive("request_error", { message: "no" }));

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(screen.queryByText(copy.joinRequestSent)).toBeNull();
        expect(button(copy.requestToJoin)).not.toBeDisabled();
    });

    it("shows the sent notice once acknowledged", async () => {
        await ask();

        await act(async () => void socket.emits[0].ack!());

        expect(screen.getByText(copy.joinRequestSent)).toBeTruthy();
    });

    it("does not show the sent notice for a sign-in refusal", async () => {
        await ask();

        await act(async () => {
            socket.receive("auth_error", { message: "no" });
            socket.emits[0].ack!();
        });

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(screen.queryByText(copy.joinRequestSent)).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("stops waiting when the server answers nothing", async () => {
        vi.useFakeTimers();
        await ask();

        await act(async () => vi.advanceTimersByTimeAsync(JOIN_ANSWER_TIMEOUT_MS));

        expect(screen.getByText(SEND_FAILED)).toBeTruthy();
        expect(button(copy.requestToJoin)).not.toBeDisabled();
    });
});

describe("Add them", () => {
    const copy = en.common.nonMemberMention;
    const users = [
        { userId: "a", userName: "Ana" },
        { userId: "b", userName: "Bo" },
    ];
    const prompt = async (scopeKind: string, extra: object = {}) => {
        renderIn(<NonMemberMentionSnackbar myself={myself} socket={null} />);
        await act(async () =>
            notifyNonMemberMentions({
                nonMemberMentions: { scopeKind, scopeId: "5", scopeName: "Atlas", users },
                ...extra,
            })
        );
    };
    const body = (names: string) =>
        screen.getByText(copy.body.replace("{names}", names).replace("{scope}", "Atlas"));

    it("in a project names the people who were not added and keeps the button", async () => {
        vi.mocked(addMembersToProjectWithNotice).mockResolvedValue({
            addedIds: ["a"],
            failedIds: ["b"],
        });
        await prompt("project");
        await click(copy.add);

        expect(screen.getByText(ADD_FAILED)).toBeTruthy();
        expect(body("Bo")).toBeTruthy();
        await click(copy.add);
        expect(vi.mocked(addMembersToProjectWithNotice).mock.calls[1][0].memberIds).toEqual(["b"]);
    });

    it("in a chat says it failed", async () => {
        vi.mocked(addMembersToGMWithNotice).mockResolvedValue({
            addedIds: [],
            failedIds: ["a", "b"],
        });
        await prompt("channel");
        await click(copy.add);

        expect(screen.getByText(ADD_FAILED)).toBeTruthy();
        expect(body("Ana, Bo")).toBeTruthy();
    });

    it("in a team folder says it failed", async () => {
        vi.mocked(grantTeamFolderMembers).mockResolvedValue(false);
        await prompt("team_folder");
        await click(copy.add);

        expect(screen.getByText(ADD_FAILED)).toBeTruthy();
    });

    it("says it failed when the add throws", async () => {
        vi.mocked(addMembersToGMWithNotice).mockRejectedValue(new Error("boom"));
        await prompt("channel");
        await click(copy.add);

        expect(screen.getByText(ADD_FAILED)).toBeTruthy();
    });

    it("closes when everyone is added", async () => {
        vi.mocked(addMembersToGMWithNotice).mockResolvedValue({
            addedIds: ["a", "b"],
            failedIds: [],
        });
        await prompt("channel");
        await click(copy.add);

        expect(screen.queryByRole("button", { name: copy.add })).toBeNull();
        expect(screen.queryByText(ADD_FAILED)).toBeNull();
    });

    it("starts clean on the next mention", async () => {
        vi.mocked(addMembersToGMWithNotice).mockResolvedValue({
            addedIds: [],
            failedIds: ["a", "b"],
        });
        await prompt("channel");
        await click(copy.add);
        await act(async () =>
            notifyNonMemberMentions({
                nonMemberMentions: {
                    scopeKind: "channel",
                    scopeId: "6",
                    scopeName: "Other",
                    users,
                },
            })
        );

        expect(screen.queryByText(ADD_FAILED)).toBeNull();
    });
});
