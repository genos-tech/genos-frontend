/**
 * The project chat pane with its card filter (MIP-3053), the real pane with its heavy children
 * stubbed: what the list is handed, where it lands, and what reading it marks read.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { __resetPmCardFilterCache } from "../features/chat/hooks/usePmCardFilter";
import { MessagesPane } from "../features/chat/MainChatPane";
import { CardFacet, writeStoredState } from "../features/chat/utils/pmCardFilter";
import type { ChatProps, MessageProps } from "../types/chat";

vi.mock("../i18n", async () => {
    const { en } = await import("../i18n/locales/en");
    return { useTranslation: () => ({ t: en }) };
});

const fetchCardFacets = vi.fn<(id: string) => Promise<CardFacet[]>>();
const markRead = vi.fn<(...a: unknown[]) => Promise<void>>();
const cursors = vi.hoisted(() => ({ value: new Map<string, { lastReadMessageId: string }>() }));
const channels = vi.hoisted(() => ({ value: new Map<string, { projectId: number | null }>() }));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        fetchCardFacets: (id: string) => fetchCardFacets(id),
        markRead: (...a: unknown[]) => markRead(...a),
        clearUnreadOnOpen: () => () => undefined,
        subscribe: () => () => undefined,
        getSnapshot: () => ({ cursorsByChannel: cursors.value, channels: channels.value }),
    },
}));
vi.mock("../hooks/tasks/useProjectStatuses", () => ({
    useProjectStatuses: () => ({ statuses: [], loaded: true, failed: false, canManage: false }),
}));

// What the list is handed, and a way to say "this one was seen".
const list = vi.hoisted(() => ({
    props: null as null | {
        chat: { messages: { taskId: number }[] };
        messages: { taskId: number }[];
        firstUnreadIndex: number | null;
        onMessageSeenIndex: (i: number) => void;
    },
}));
vi.mock("../features/chat/components/shared/MessageListRenderer", () => ({
    MessageListRenderer: (props: NonNullable<typeof list.props>) => {
        list.props = props;
        return (
            <ul data-testid="list">
                {props.messages.map((m) => (
                    <li key={m.taskId}>card {m.taskId}</li>
                ))}
            </ul>
        );
    },
}));
vi.mock("../features/chat/components/shared/PinnedMessagesFrame", () => ({
    // Like the real frame, hands the pane's read handler on to what it wraps.
    PinnedMessagesFrame: ({
        children,
        onMessageSeenIndex,
    }: {
        children: (f: (i: number) => void) => React.ReactNode;
        onMessageSeenIndex: (i: number) => void;
    }) => children(onMessageSeenIndex),
}));
vi.mock("../features/chat/components/shared/ChatEditorSection", () => ({
    ChatEditorSection: () => null,
}));
vi.mock("../features/chat/components/shared/RetentionBanner", () => ({
    RetentionBanner: () => null,
}));
vi.mock("../features/chat/components/shared/ErrorSnackbar", () => ({ ErrorSnackbar: () => null }));
vi.mock("../features/chat/ToDoPane", () => ({ ToDoPane: () => null }));
vi.mock("../features/chat/hooks/useScrollManagement", () => ({
    useScrollManagement: () => ({
        handleRangeChanged: vi.fn(),
        visibleRangeRef: { current: null },
        virtuosoRef: { current: null },
    }),
}));
vi.mock("../features/chat/components/headers/MainChatPaneHeader", () => ({
    MainChatPaneHeader: ({ filterSlot }: { filterSlot?: React.ReactNode }) => (
        <div data-testid="header">{filterSlot}</div>
    ),
}));

afterEach(cleanup);

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const card = (n: number) =>
    ({
        taskId: n,
        messageIdWithChatId: uuid(n),
        tsUpdated: "t",
        numReplies: 0,
        taskStatus: "Open",
    }) as unknown as MessageProps;
const CARDS = [1, 2, 3, 4].map(card);

const facet = (taskId: number, mine: CardFacet["mine"]): CardFacet => ({
    taskId,
    isMilestone: false,
    status: "Open",
    customStatusId: null,
    effectiveStatus: "Open",
    priority: null,
    effortLevel: null,
    tags: [],
    milestoneId: null,
    sprintId: null,
    assigneeIds: [],
    dueDate: null,
    mine,
});

const pane = (
    chatType = 3,
    messages = CARDS,
    over: { project?: unknown; teamProjects?: unknown[] } = {}
) => {
    const chat = {
        chatType,
        chatId: "chan-1",
        project: "project" in over ? over.project : { projectId: 5, projectTags: [] },
        messages,
    } as unknown as ChatProps;
    const props = {
        currentMainChatId: 1,
        incompleteTodoCount: 0,
        isToDoVisible: false,
        myself: { userId: "me" },
        paneSizePCT: 50,
        setIsToDoVisible: vi.fn(),
        setMyself: vi.fn(),
        setTodoFromMessageBubble: vi.fn(),
        socket: null,
        useCM: { currentMainChat: chat },
        usePM: { teamProjects: over.teamProjects ?? [] },
        useTEM: { teamMembers: [] },
        useTM: {},
        useUISM: {},
    } as unknown as React.ComponentProps<typeof MessagesPane>;
    return render(
        <CssVarsProvider>
            <MessagesPane {...props} />
        </CssVarsProvider>
    );
};

beforeEach(() => {
    window.localStorage.clear();
    __resetPmCardFilterCache();
    cursors.value = new Map();
    channels.value = new Map();
    list.props = null;
    fetchCardFacets.mockReset();
    markRead.mockReset();
    markRead.mockResolvedValue(undefined);
    // Task 1 and 3 are mine; 2 and 4 are not.
    fetchCardFacets.mockResolvedValue([
        facet(1, ["assignee"]),
        facet(2, []),
        facet(3, ["reporter"]),
        facet(4, []),
    ]);
});

describe("All tasks", () => {
    it("hands the list every card, shows the filter button, and reads nothing", async () => {
        pane();
        expect(screen.getAllByTestId("list")[0].children).toHaveLength(4);
        expect(list.props?.chat.messages).toHaveLength(4);
        expect(screen.getByRole("button", { name: "Filter cards" })).toBeTruthy();
        expect(screen.queryByTestId("pm-filter-strip")).toBeNull();
        expect(fetchCardFacets).not.toHaveBeenCalled();
    });
});

describe("a chat opened from a URL on a cold load", () => {
    it("has the filter and applies a saved choice, though the chat was built without its project", async () => {
        // Found in a real browser: the chat had no `project`, and the saved filter never came back.
        channels.value = new Map([["chan-1", { projectId: 5 }]]);
        writeStoredState(5, { kind: "preset", preset: "mine" });
        pane(3, CARDS, { project: undefined });
        expect(screen.getByRole("button", { name: "Filter cards" })).toBeTruthy();
        await waitFor(() => expect(screen.getByText("Showing 2 of 4 cards")).toBeTruthy());
    });
});

describe("Customize in the pane", () => {
    const openCustomize = () => {
        fireEvent.click(screen.getByRole("button", { name: "Filter cards" }));
        fireEvent.click(screen.getByRole("menuitem", { name: /Customize/ }));
        return screen.getByRole("dialog");
    };

    it("offers the project's tags from the project list, since the chat's own project has none", () => {
        pane(3, CARDS, {
            teamProjects: [
                {
                    projectId: 5,
                    projectTags: [
                        { tagName: "bugfix", tagColor: "#8e23ff", tagTextColor: "" },
                        { tagName: "ui", tagColor: "#00ffff", tagTextColor: "" },
                    ],
                },
            ],
        });
        const dialog = openCustomize();
        expect(within(dialog).getByText("Tags")).toBeTruthy();
        expect(within(dialog).getByRole("button", { name: "bugfix" })).toBeTruthy();
        expect(within(dialog).getByRole("button", { name: "ui" })).toBeTruthy();
        // The color a person gave the tag reaches its chip (from the project list, not the chat).
        const dot = (name: string) =>
            within(dialog)
                .getByRole("button", { name })
                .parentElement?.querySelector(`span[title="${name}"]`)?.innerHTML ?? "";
        expect(dot("bugfix")).toMatch(/#8e23ff|rgb\(142, 35, 255\)/i);
        expect(dot("ui")).toMatch(/#00ffff|rgb\(0, 255, 255\)/i);
    });

    it("offers no Tags group for a project that has none", () => {
        pane(3, CARDS, { teamProjects: [{ projectId: 5, projectTags: [] }] });
        expect(within(openCustomize()).queryByText("Tags")).toBeNull();
    });
});

describe("a chat that is not a project chat", () => {
    it("has no filter button", () => {
        pane(1);
        expect(screen.queryByRole("button", { name: "Filter cards" })).toBeNull();
        expect(fetchCardFacets).not.toHaveBeenCalled();
    });
});

describe("My tasks", () => {
    beforeEach(() => writeStoredState(5, { kind: "preset", preset: "mine" }));

    it("hands the list, and everything that works by position, only the cards that pass", async () => {
        pane();
        await waitFor(() => expect(screen.getByText("Showing 2 of 4 cards")).toBeTruthy());
        expect(screen.getByTestId("list").children).toHaveLength(2);
        expect(list.props?.messages.map((m) => m.taskId)).toEqual([1, 3]);
        // The chat the list sees is the same view, so its indexes agree with what it draws.
        expect(list.props?.chat.messages.map((m) => m.taskId)).toEqual([1, 3]);
    });

    it("draws nothing at all until the first facts are here, rather than every card", async () => {
        let resolve!: (v: CardFacet[]) => void;
        fetchCardFacets.mockReturnValue(new Promise((r) => (resolve = r)));
        pane();
        expect(screen.getByText("Applying the filter…")).toBeTruthy();
        expect(screen.getByTestId("list").children).toHaveLength(0);
        await act(async () =>
            resolve([facet(1, ["assignee"]), facet(2, []), facet(3, []), facet(4, [])])
        );
        await waitFor(() => expect(screen.getByTestId("list").children).toHaveLength(1));
    });

    it("lands on the first unread card still shown, though the read cursor sits on a hidden one", async () => {
        // Read up to card 2, which "mine" hides. The first unread is card 3 (full index 2), and
        // it is shown, at index 1 of the view.
        cursors.value = new Map([["chan-1", { lastReadMessageId: uuid(2) }]]);
        pane();
        await waitFor(() => expect(list.props?.messages).toHaveLength(2));
        expect(list.props?.firstUnreadIndex).toBe(1);
    });

    it("lands at the bottom when everything from the first unread on is hidden", async () => {
        cursors.value = new Map([["chan-1", { lastReadMessageId: uuid(3) }]]);
        pane();
        await waitFor(() => expect(list.props?.messages).toHaveLength(2));
        // The first unread is card 4, which is hidden, and nothing after it is shown.
        expect(list.props?.firstUnreadIndex).toBeNull();
    });

    it("seeing the last card shown reads the whole chat, the hidden card after it included", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            pane();
            await waitFor(() => expect(list.props?.messages).toHaveLength(2));
            act(() => list.props!.onMessageSeenIndex(1)); // card 3, the last card shown
            await act(async () => {
                await vi.advanceTimersByTimeAsync(700);
            });
            expect(markRead).toHaveBeenCalledTimes(1);
            expect(markRead).toHaveBeenCalledWith("chan-1", uuid(4), undefined);
        } finally {
            vi.useRealTimers();
        }
    });

    it("seeing a card before the last reads up to that card only", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            pane();
            await waitFor(() => expect(list.props?.messages).toHaveLength(2));
            act(() => list.props!.onMessageSeenIndex(0)); // card 1
            await act(async () => {
                await vi.advanceTimersByTimeAsync(700);
            });
            expect(markRead).toHaveBeenCalledWith("chan-1", uuid(1), undefined);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe("when nothing passes", () => {
    it("says so instead of drawing an empty list, and Show all brings every card back", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        fetchCardFacets.mockResolvedValue([1, 2, 3, 4].map((n) => facet(n, [])));
        pane();
        await waitFor(() => expect(screen.getByTestId("pm-filter-empty")).toBeTruthy());
        expect(screen.queryByTestId("list")).toBeNull();
        screen.getByRole("button", { name: "Show all cards" }).click();
        await waitFor(() => expect(screen.getByTestId("list").children).toHaveLength(4));
        expect(screen.queryByTestId("pm-filter-empty")).toBeNull();
    });
});

describe("when the facts cannot be read", () => {
    it("shows every card and says the filter could not be loaded", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        fetchCardFacets.mockRejectedValue(new Error("down"));
        pane();
        await waitFor(() =>
            expect(
                screen.getByText("The filter could not be loaded, so every card is shown.")
            ).toBeTruthy()
        );
        expect(screen.getByTestId("list").children).toHaveLength(4);
    });
});
