/**
 * History rows, activity rows and a click on a message in a project chat (MIP-3810). A number
 * in a project chat's address is a task's, so they name the message by its id.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryShell } from "../components/layout/HistoryShell";
import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";
import { ChatListItemForActivity } from "../features/chat/components/sidebar/activity/chatListItemForActivity";
import { resolveV3MessageUuid } from "../features/chat/utils/channelIdResolvers";
import { parseChatRoute } from "../features/chat/utils/parseChatRoute";
import { channelService } from "../services/channel/channelService";
import { ChannelKind, type Message } from "../types/channel";

const navigate = vi.hoisted(() => vi.fn());
const record = vi.hoisted(() => vi.fn());
const history = vi.hoisted(() => ({ open: {} as Record<string, (e: unknown) => void> }));

vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigate,
}));
vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../hooks/common/historyState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../hooks/common/historyState")>()),
    useHistory: () => ({ record }),
}));
vi.mock("../components/layout/historyDialog", () => ({
    HistoryDialog: {
        Component: (props: Record<string, (e: unknown) => void>) => {
            history.open = props;
            return null;
        },
        preload: () => Promise.resolve(),
    },
}));
vi.mock("../hooks/common/useHistoryTracker", () => ({ useHistoryTracker: () => {} }));
vi.mock("../features/chat/hooks/useActivityStatus", () => ({
    useActivityStatus: () => ({ updateActivityReadStatus: vi.fn(), groupedReactions: [] }),
}));
vi.mock("../features/chat/components/sidebar/activity/ActivityContent", () => ({
    ActivityContent: () => <span>content</span>,
}));
vi.mock("../features/chat/components/sidebar/activity/ActivityHeader", () => ({
    ActivityHeader: ({ ids }: { ids: { title: string } }) => <span id={ids.title}>the row</span>,
}));
vi.mock("../components/messageBody/MessageBody", () => ({
    MessageBody: () => <div data-testid="body" />,
}));
vi.mock("../features/chat/taskCards/TaskMessageCard", () => ({
    TaskMessageCard: () => <div data-testid="body" />,
}));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: () => null,
}));
vi.mock("../features/chat/components/bubbles/BubbleUserName", () => ({
    BubbleUserName: () => null,
}));
vi.spyOn(console, "warn").mockImplementation(() => {});

const CHANNEL = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
/** Message 3 has no card of its own, and task 3's card is message 4. */
const PLAIN = id(3);
const CARD = id(4);

const row = (seq: number, taskId: number | null): Message => ({
    id: id(seq),
    channelId: CHANNEL,
    channelKind: ChannelKind.PM,
    sender: {
        userId: "user-a",
        userName: "Alice",
        userEmail: "a@x",
        avatarImgPath: null,
        isSystemUser: false,
    },
    seq,
    body: [],
    bodyText: `m${seq}`,
    parentId: null,
    threadRootId: null,
    isThreadReply: false,
    replyCount: 0,
    reactions: [],
    mentions: [],
    attachments: [],
    metadata: {},
    taskId,
    displayId: null,
    taskStatus: null,
    editedAt: null,
    deletedAt: null,
    tsSent: "2026-01-02T00:00:00Z",
    tsUpdated: "2026-01-02T00:00:00Z",
});

/** The message a project chat opens for the `/message/:id` segment `ref`. */
const opened = (ref: number | string) => resolveV3MessageUuid(CHANNEL, ref, true);
const navigated = () => opened(parseChatRoute(navigate.mock.lastCall![0]).messageId!);

beforeAll(() => {
    channelService.handleMessageCreated(row(3, null));
    channelService.handleMessageCreated(row(4, 3));
    vi.spyOn(channelService, "syncChannel").mockResolvedValue(undefined as never);
});
afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

describe("a history row", () => {
    const moveToSpecificChat = vi.fn();
    const mount = () =>
        render(
            <HistoryShell
                useCM={{ moveToSpecificChat } as never}
                useNM={{} as never}
                usePM={{} as never}
                useSM={{} as never}
                useTM={{} as never}
                open
                onClose={vi.fn()}
            />
        );
    const entry = { chatId: CHANNEL, chatType: 3, label: "Project", openedAt: 1 };
    const ref = () => moveToSpecificChat.mock.lastCall![7];

    it.each([
        ["a chat row", "onOpenChat", { kind: "chat" }],
        ["a thread row", "onOpenThread", { kind: "thread", threadId: CARD }],
    ])("opens its message: %s", (_name, opener, kind) => {
        mount();
        act(() => history.open[opener]({ ...entry, ...kind, messageId: 3, messageUuid: PLAIN }));
        expect(ref()).toBe(PLAIN);
    });

    it("opens its message when it was stored with the number only", () => {
        mount();
        act(() => history.open.onOpenChat({ ...entry, kind: "chat", messageId: 3 }));
        expect(opened(ref())).toBe(PLAIN);
    });

    it("keeps the number of a message that is not loaded", () => {
        mount();
        act(() => history.open.onOpenChat({ ...entry, kind: "chat", messageId: 9 }));
        expect(ref()).toBe(9);
    });

    it("opens the chat alone when it has no message", () => {
        mount();
        act(() => history.open.onOpenChat({ ...entry, kind: "chat", messageId: null }));
        expect(ref()).toBeUndefined();
    });

    it("is recorded with the message id", async () => {
        const real = await vi.importActual<typeof import("../hooks/common/useHistoryTracker")>(
            "../hooks/common/useHistoryTracker"
        );
        const useCM = {
            currentMainChat: {
                chatId: CHANNEL,
                chatType: 3,
                chatName: "Project",
                messages: [{ messageId: 3, messageIdWithChatId: PLAIN, contentText: "m3" }],
                moveToSpecificIndex: PLAIN,
            },
        };
        const Probe = () => {
            real.useHistoryTracker({
                useCM: useCM as never,
                useNM: { tabsApi: {}, teamNoteMeta: [], teamNoteFolders: [] } as never,
                usePM: {} as never,
                useSM: {} as never,
                useTM: {} as never,
            });
            return null;
        };
        render(<Probe />);
        expect(record).toHaveBeenCalledWith(
            expect.objectContaining({ kind: "chat", messageId: 3, messageUuid: PLAIN })
        );
    });
});

describe("an activity row", () => {
    const myself = { userId: "me", userName: "Me", userEmail: "", teamId: "t1" } as never;
    const press = async (seq: number, taskId: number | null) => {
        const activity = v3ActivityToLegacy(
            {
                id: "act-1",
                activityType: 3,
                recipientUserId: "me",
                teamId: "t1",
                channelId: CHANNEL,
                channelKind: 3,
                messageId: id(seq),
                surfaceType: null,
                actor: { userId: "b", userName: "Bob", userEmail: "" },
                meta: {},
                isRead: true,
                tsCreated: "2026-01-02T00:00:00Z",
                message: { ...row(seq, taskId), sender: row(seq, taskId).sender },
            } as never,
            myself
        );
        render(
            <CssVarsProvider>
                <MemoryRouter>
                    <ChatListItemForActivity
                        activity={activity}
                        activityMessages={[activity]}
                        myself={myself}
                        selectedActivityId=""
                        setCurrentProject={vi.fn()}
                        setMyself={vi.fn()}
                        setSelectedActivityId={vi.fn()}
                        socket={null}
                        useTEM={{} as never}
                        useTM={{ isCreatingTask: { flag: false } } as never}
                        useUISM={{} as never}
                        useCM={
                            {
                                allChats: [],
                                setNotMoveChatPaneType: vi.fn(),
                                setCurrentMainChat: vi.fn(),
                                setCurrentSubChat: vi.fn(),
                                setIsMainChatVisible: vi.fn(),
                                setIsThreadVisible: vi.fn(),
                            } as never
                        }
                    />
                </MemoryRouter>
            </CssVarsProvider>
        );
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: /the row/ }));
        });
    };

    it("opens its message", async () => {
        await press(3, null);
        expect(navigated()).toBe(PLAIN);
    });

    it("names a task's card by the task's number", async () => {
        await press(4, 3);
        expect(navigate).toHaveBeenLastCalledWith(`/workspace/chat/pm/${CHANNEL}/message/3`);
        expect(navigated()).toBe(CARD);
    });
});

describe("a click on a message in a project chat", () => {
    const click = (seq: number, taskId: number | null) => {
        render(
            <CssVarsProvider>
                <MessageBubble
                    chat={{ chatId: CHANNEL, chatType: 3, messages: [] } as never}
                    isFocused={false}
                    isSimpleBubble={false}
                    myself={{ userId: "me", teamId: "t1" } as never}
                    setEditTargetMessage={vi.fn()}
                    setIsInEdit={vi.fn()}
                    setMyself={vi.fn()}
                    setTodoFromMessageBubble={vi.fn()}
                    socket={null}
                    usePM={{} as never}
                    useTEM={{} as never}
                    useUISM={{} as never}
                    variant="received"
                    message={
                        {
                            messageId: seq,
                            messageIdWithChatId: id(seq),
                            content: [{ type: "paragraph", content: [] }],
                            numReplies: 0,
                            taskId,
                            reactions: [],
                            sender: { userId: "u2", userName: "Ann", isSystemUser: true },
                            tsSent: "2026-01-02T00:00:00Z",
                            tsUpdated: "2026-01-02T00:00:00Z",
                        } as never
                    }
                    useCM={
                        {
                            flaggedMessages: [],
                            setIsMainChatVisible: vi.fn(),
                            setIsThreadVisible: vi.fn(),
                        } as never
                    }
                    useTM={
                        {
                            setIsTaskPreviewVisible: vi.fn(),
                            setIsCreatingTask: vi.fn(),
                            setCurrentPreviewTaskId: vi.fn(),
                        } as never
                    }
                />
            </CssVarsProvider>
        );
        fireEvent.click(screen.getByTestId("body"));
    };

    it("names the message it opens", () => {
        click(3, null);
        expect(navigated()).toBe(PLAIN);
    });

    it("names a task's card by the task's number", () => {
        click(4, 3);
        expect(navigate).toHaveBeenLastCalledWith(`/workspace/chat/pm/${CHANNEL}/message/3`);
    });
});
