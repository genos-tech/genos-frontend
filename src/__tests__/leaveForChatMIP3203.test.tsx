/**
 * MIP-3203: "message" on a member profile goes to Chats. The dialogs under that profile are
 * mounted outside the screens, so each has to close or it stays on top of the chat.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
import { announceLeftForChat } from "../features/admin/services/leaveForChat";
import { ModalTaskDiagram } from "../features/tasks/diagram/components/ModalTaskDiagram";
import { useUrlLinkModalState } from "../hooks/common/useUrlLinkModalState";
import { channelService } from "../services/channel/channelService";
import { resetModalHistoryForTests } from "../utils/modalHistory";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../features/admin/services/loadTeamMemberInfo", () => ({
    loadTeamMemberInfo: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        getSnapshot: vi.fn(() => ({ channels: new Map(), membersByChannel: new Map() })),
        createChannel: vi.fn(),
    },
}));
vi.mock("../features/tasks/diagram/hooks/useTaskGraphData", () => ({
    useTaskGraphData: () => ({ overview: null }),
}));
vi.mock("../features/tasks/diagram/components/TaskFlowCanvas", () => ({
    TaskFlowCanvasView: () => <div data-testid="canvas" />,
}));

const user = (userId: string, userName: string) =>
    ({
        teamId: "team-1",
        userId,
        userName,
        userEmail: "",
        avatarImgPath: "",
        tsJoined: "",
        tsLastSeen: "",
        customStatus: "",
    }) as never;

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 50)));

beforeEach(() => resetModalHistoryForTests());
afterEach(() => vi.restoreAllMocks());

const pressMessage = async () => {
    const left = vi.fn();
    window.addEventListener("genos:leave-for-chat", left);
    render(
        <MemoryRouter>
            <CssVarsProvider>
                <UserProfile
                    isYou={false}
                    myself={user("me", "Me")}
                    setMyself={vi.fn()}
                    setOpenUserProfile={vi.fn()}
                    socket={null}
                    useCM={{ setCurrentMainChat: vi.fn(), setIsMainChatVisible: vi.fn() } as never}
                    user={user("user-1", "Alice")}
                    useUISM={{} as never}
                    openUserProfile
                />
            </CssVarsProvider>
        </MemoryRouter>
    );
    await userEvent.click(screen.getByRole("button", { name: /dm to alice/i }));
    return left;
};

describe("message on a member profile", () => {
    it("says the person left for the chat", async () => {
        vi.mocked(channelService.createChannel).mockResolvedValueOnce({ id: "c1" } as never);
        const left = await pressMessage();
        await waitFor(() => expect(left).toHaveBeenCalledTimes(1));
    });

    it("says nothing when the chat could not be opened", async () => {
        vi.mocked(channelService.createChannel).mockRejectedValueOnce(new Error("offline"));
        vi.spyOn(console, "error").mockImplementation(() => {});
        const left = await pressMessage();
        await settle();
        expect(left).not.toHaveBeenCalled();
    });
});

describe("what closes under it", () => {
    it("the task graph", () => {
        const onClose = vi.fn();
        render(
            <CssVarsProvider>
                <ModalTaskDiagram
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    open
                    projectId={1}
                    rootLabel="KDS-5"
                    rootTaskId={5}
                    usePM={{} as never}
                    useTM={{} as never}
                    onClose={onClose}
                />
            </CssVarsProvider>
        );
        act(() => announceLeftForChat());
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("a preview, without stepping back over the chat", async () => {
        const navigate = vi.fn();
        const { result } = renderHook(() => useUrlLinkModalState({ navigate }));
        act(() => {
            result.current.openModalByHref("/workspace/tasks/project/1/task/5");
        });
        expect(result.current.target).not.toBeNull();

        // The profile's navigation pushes the chat first.
        window.history.pushState(null, "", "/workspace/chat");
        const go = vi.spyOn(window.history, "go");
        act(() => announceLeftForChat());
        await settle();

        expect(result.current.target).toBeNull();
        expect(go).not.toHaveBeenCalled();
        expect(window.location.pathname).toBe("/workspace/chat");
    });
});
