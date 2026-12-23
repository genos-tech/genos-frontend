/**
 * MIP-3579: an activity row the API sends with `meta.taskUrl` opens the task, from the feed row
 * and from its toast.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { ChatListItemForActivity } from "../features/chat/components/sidebar/activity/chatListItemForActivity";
import { activityRowKey } from "../features/chat/utils/viaActivityModalHref";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { intentDestination } from "../services/notifications/intentDestination";
import { buildActivityIntent } from "../services/notifications/notificationRouter";
import type { ActivityMessageProps } from "../types/chat";
import { parseInternalUrl } from "../utils/parseInternalUrl";

const navigateMock = vi.fn();
const openModalByHrefMock = vi.fn<(href: string, opts?: unknown) => "opened">(() => "opened");
const markReadMock = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigateMock,
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/chat/hooks/useActivityStatus", () => ({
    useActivityStatus: () => ({ updateActivityReadStatus: markReadMock, groupedReactions: [] }),
}));
vi.mock("../features/chat/components/sidebar/activity/ActivityContent", () => ({
    ActivityContent: () => <span>content</span>,
}));
vi.mock("../features/chat/components/sidebar/activity/ActivityHeader", () => ({
    ActivityHeader: ({ ids }: { ids: { title: string } }) => <span id={ids.title}>the card</span>,
}));

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

const ME = "me-0000";
const myself = { userId: ME, userName: "Me", userEmail: "", teamId: "t1" } as never;
const PM_CHANNEL = "0d47f3e6-9a0f-4f35-a6b2-21b57a7761dd";
const TASK = "/workspace/tasks/project/1064/task/14301";
const actor = { userId: "b-1111", userName: "Bob", userEmail: "" };

/** A row of a project chat as the API sends it (`ActivitySerializer`). */
const wire = (
    over: Record<string, unknown> = {},
    message: Record<string, unknown> = {}
): Parameters<typeof v3ActivityToLegacy>[0] =>
    ({
        id: "act-1",
        activityType: 1,
        recipientUserId: ME,
        teamId: "t1",
        channelId: PM_CHANNEL,
        channelKind: 3,
        messageId: "m-1",
        surfaceType: null,
        actor,
        meta: { taskUrl: TASK },
        isRead: false,
        tsCreated: "2026-12-24T09:00:00Z",
        message: {
            id: "m-1",
            channelId: PM_CHANNEL,
            channelKind: 3,
            isThreadReply: true,
            parentId: "root-1",
            seq: 3,
            taskId: 14301,
            displayId: "WR-13",
            bodyText: "A reply under the card",
            metadata: {},
            sender: { ...actor, isSystemUser: false },
            ...message,
        },
        ...over,
    }) as never;

const comment = { metadata: { taskCommentId: 2 } };

describe("the adapter carries the task link", () => {
    it("keeps the path the API sends", () => {
        expect(v3ActivityToLegacy(wire(), myself).taskUrl).toBe(TASK);
    });

    it.each([
        ["no meta.taskUrl", undefined],
        ["another origin", "https://example.com/workspace/tasks/project/1/task/2"],
        ["a protocol-relative address", "//example.com/workspace/tasks/project/1/task/2"],
        ["a page that is not a task", "/workspace/chat/pm/abc"],
        ["something after the task", `${TASK}/../../../admin`],
        ["a number", 14301],
    ])("keeps only an in-app task path: %s", (_name, taskUrl) => {
        const row = v3ActivityToLegacy(wire({ meta: { taskUrl } }), myself);
        expect("taskUrl" in row).toBe(false);
    });
});

const renderRow = (activity: ActivityMessageProps, { withModal = true } = {}) => {
    const useCM = {
        allChats: [],
        setNotMoveChatPaneType: vi.fn(),
        setCurrentMainChat: vi.fn(),
        setCurrentSubChat: vi.fn(),
        setCurrentThreadChat: vi.fn(),
        setIsMainChatVisible: vi.fn(),
        setIsThreadVisible: vi.fn(),
    };
    const setSelectedActivityId = vi.fn();
    const row = (
        <ChatListItemForActivity
            activity={activity}
            activityMessages={[activity]}
            myself={myself}
            selectedActivityId=""
            setCurrentProject={vi.fn()}
            setMyself={vi.fn()}
            setSelectedActivityId={setSelectedActivityId}
            socket={null}
            useCM={useCM as never}
            useTEM={{} as never}
            useTM={{ isCreatingTask: { flag: false } } as never}
            useUISM={{} as never}
        />
    );
    render(
        <CssVarsProvider>
            <MemoryRouter>
                {withModal ? (
                    <UrlLinkModalProvider value={{ openModalByHref: openModalByHrefMock }}>
                        {row}
                    </UrlLinkModalProvider>
                ) : (
                    row
                )}
            </MemoryRouter>
        </CssVarsProvider>
    );
    return { useCM, setSelectedActivityId };
};
const press = async () => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /the card/ }));
    });
};

describe("a click on a row with a task link", () => {
    it.each([
        ["a reply under the task's card", wire(), TASK],
        ["a task comment", wire({ activityType: 3 }, comment), `${TASK}/comment/2`],
        ["a reaction on my comment", wire({ activityType: 2 }, comment), `${TASK}/comment/2`],
        [
            "a change made through an AI app",
            wire({ meta: { taskUrl: TASK, via: { kind: "oauth", app: "claude" } } }, comment),
            `${TASK}/comment/2`,
        ],
    ])("opens the task and marks the row read: %s", async (_name, payload, href) => {
        const { useCM, setSelectedActivityId } = renderRow(v3ActivityToLegacy(payload, myself));

        await press();

        expect(openModalByHrefMock).toHaveBeenCalledTimes(1);
        expect(openModalByHrefMock).toHaveBeenCalledWith(href, { fullPageHref: href });
        expect(parseInternalUrl(href)).toMatchObject({ kind: "task", taskId: 14301 });
        expect(setSelectedActivityId).toHaveBeenCalledWith("act-1");
        expect(markReadMock).toHaveBeenCalledTimes(1);
        expect(useCM.setCurrentThreadChat).not.toHaveBeenCalled();
        expect(useCM.setCurrentMainChat).not.toHaveBeenCalled();
        expect(navigateMock).not.toHaveBeenCalled();
    });

    it("leaves a row that is already read as it is", async () => {
        renderRow(v3ActivityToLegacy(wire({ isRead: true }), myself));

        await press();

        expect(openModalByHrefMock).toHaveBeenCalledTimes(1);
        expect(markReadMock).not.toHaveBeenCalled();
    });

    it("goes to the task page where there is no preview modal", async () => {
        renderRow(v3ActivityToLegacy(wire(), myself), { withModal: false });

        await press();

        expect(navigateMock).toHaveBeenCalledWith(TASK);
        expect(markReadMock).toHaveBeenCalledTimes(1);
    });

    it("a row without a task link opens its thread", async () => {
        const { useCM } = renderRow(v3ActivityToLegacy(wire({ meta: {} }), myself));

        await press();

        expect(openModalByHrefMock).not.toHaveBeenCalled();
        expect(useCM.setCurrentThreadChat).toHaveBeenCalled();
    });
});

describe("the feed's row key", () => {
    const keys = (payload: Parameters<typeof v3ActivityToLegacy>[0]) => {
        const row = v3ActivityToLegacy(payload, myself);
        return [activityRowKey(row), activityRowKey({ ...row, isRead: true })];
    };

    it("stays the same when a row that opens a modal is marked read", () => {
        // So the row is still there for the modal to give the focus back to.
        expect(keys(wire())).toEqual(["act-1", "act-1"]);
        expect(keys(wire({ meta: { via: { kind: "oauth" } } }))).toEqual(["act-1", "act-1"]);
    });

    it("follows the read state for any other row", () => {
        const [unread, read] = keys(wire({ meta: {} }));
        expect(unread).not.toBe(read);
    });
});

describe("the toast of a row with a task link", () => {
    const useTEM = { teamMemberProfiles: {}, currentTeam: null } as never;
    const noChats = { allChats: [] } as never;
    const withPm = {
        allChats: [{ chatType: 3, chatId: PM_CHANNEL, project: { projectId: 1064 } }],
    } as never;
    const destination = (payload: Parameters<typeof v3ActivityToLegacy>[0], useCM: never) => {
        const intent = buildActivityIntent(
            v3ActivityToLegacy(payload, myself),
            myself,
            useTEM,
            useCM
        );
        expect(intent).not.toBeNull();
        return intentDestination(intent!);
    };

    it.each([
        ["without the project chat", noChats],
        ["with the project chat", withPm],
    ])("opens the task at the comment, %s", (_name, useCM) => {
        expect(destination(wire({ activityType: 3 }, comment), useCM)).toEqual({
            kind: "path",
            path: `${TASK}/comment/2`,
        });
        expect(destination(wire({}, comment), useCM)).toEqual({
            kind: "path",
            path: `${TASK}/comment/2`,
        });
    });
});
