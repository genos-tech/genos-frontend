/**
 * MIP-3622: a thread or a link that selects a task also says which project the task is in, so the
 * loaders ask the server for it there.
 */
import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { useChatRouting } from "../features/chat/hooks/useChatRouting";
import { useTaskRouting } from "../features/tasks/hooks/useTaskRouting";
import { useThreadTaskHandling } from "../hooks/common/useThreadTaskHandling";

const CHAT = "11111111-1111-4111-8111-111111111111";
const THREAD = "22222222-2222-4222-8222-222222222222";

vi.mock("../features/chat/utils/channelIdResolvers", () => ({
    resolveV3MessageUuid: () => null,
    resolveV3ThreadRootUuid: () => THREAD,
}));
const cached = vi.hoisted(() => ({ project: undefined as { projectId: number } | undefined }));
vi.mock("../features/chat/services/loadV3SpecificThreadMessages", () => ({
    loadV3SpecificThreadMessages: vi.fn(async () => []),
    readV3CachedThreadMessages: () => [
        {
            messageId: 1,
            messageIdWithChatIdAndThreadId: THREAD,
            project: cached.project,
            taskExist: true,
            taskId: 11,
            threadId: THREAD,
        },
    ],
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: { syncChannel: vi.fn(async () => undefined) },
}));

const at =
    (path: string) =>
    ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    );

describe("a selection names the task's project (MIP-3622)", () => {
    const followThreadLink = (chatProject?: { projectId: number }) => {
        const setCurrentPreviewTaskId = vi.fn();
        const chat = { chatId: CHAT, chatType: 3, project: chatProject };
        const useCM = {
            allChats: [chat],
            currentChatPaneType: 3,
            currentMainChat: chat,
            currentThreadChat: undefined,
            isThreadVisible: false,
            notMoveChatPaneType: false,
            setCurrentChatPaneType: vi.fn(),
            setCurrentMainChat: vi.fn(),
            setCurrentThreadChat: vi.fn(),
            setIsThreadVisible: vi.fn(),
            setNotMoveChatPaneType: vi.fn(),
        };
        renderHook(
            () =>
                useChatRouting({
                    useCM: useCM as never,
                    useTM: { setCurrentPreviewTaskId } as never,
                    myself: { userId: "u1", teamId: "t1" } as never,
                    isActiveRoute: true,
                }),
            { wrapper: at(`/workspace/chat/pm/${CHAT}/thread/11`) }
        );
        return setCurrentPreviewTaskId;
    };

    const openThread = (thread: object, mainChat?: object, allChats: object[] = []) => {
        const setCurrentPreviewTaskId = vi.fn();
        renderHook(() =>
            useThreadTaskHandling({
                useCM: {
                    allChats,
                    currentMainChat: mainChat,
                    currentThreadChat: thread,
                    isThreadVisible: true,
                },
                useTM: { setCurrentPreviewTaskId },
            })
        );
        return setCurrentPreviewTaskId;
    };

    it("a thread link: the project on the thread's messages", () => {
        cached.project = { projectId: 2 };

        expect(followThreadLink()).toHaveBeenCalledWith(11, 2);
    });

    it("a thread link whose messages carry none: the project chat's", () => {
        cached.project = undefined;

        expect(followThreadLink({ projectId: 2 })).toHaveBeenCalledWith(11, 2);
    });

    it("the open thread's task: the thread's project", () => {
        const thread = { chatId: CHAT, taskId: 11, project: { projectId: 2 } };

        expect(openThread(thread)).toHaveBeenCalledWith(11, 2);
    });

    it("an open thread with none: the project of its chat on screen", () => {
        const thread = { chatId: CHAT, taskId: 11 };

        expect(
            openThread(thread, { chatId: CHAT, project: { projectId: 2 } })
        ).toHaveBeenCalledWith(11, 2);
    });

    it("an open thread with none: the project of its chat in the list", () => {
        const thread = { chatId: CHAT, taskId: 11 };
        const chats = [{ chatId: CHAT, project: { projectId: 2 } }];

        expect(openThread(thread, undefined, chats)).toHaveBeenCalledWith(11, 2);
    });

    it("another chat's project is not taken", () => {
        const thread = { chatId: CHAT, taskId: 11 };

        expect(
            openThread(thread, { chatId: THREAD, project: { projectId: 2 } })
        ).toHaveBeenCalledWith(11, undefined);
    });

    const followTaskLink = (shown?: { id: number; project: { projectId: number } }) => {
        const setCurrentPreviewTaskId = vi.fn();
        const useTM = {
            currentPreviewTaskId: shown?.id ?? -1,
            currentPreviewKind: "task",
            currentPreviewMilestoneId: -1,
            isTaskPreviewVisible: false,
            currentPreviewTask: shown,
            setCurrentPreviewTaskId,
            setIsTaskPreviewVisible: vi.fn(),
            loadTask: vi.fn(() => Promise.resolve()),
        };
        const usePM = {
            teamProjects: [{ projectId: 1 }, { projectId: 2 }],
            currentProject: { projectId: 1 },
            openProject: vi.fn(),
            setCurrentProject: vi.fn(),
        };

        renderHook(
            () =>
                useTaskRouting({
                    usePM: usePM as never,
                    useTM: useTM as never,
                    isActiveRoute: true,
                }),
            { wrapper: at("/workspace/tasks/project/2/task/13") }
        );
        return setCurrentPreviewTaskId;
    };

    it("a task link", () => {
        expect(followTaskLink()).toHaveBeenCalledWith(13, 2);
    });

    it("a link to the task already shown, under another project", () => {
        const shown = { id: 13, project: { projectId: 1 } };

        expect(followTaskLink(shown)).toHaveBeenCalledWith(13, 2);
    });

    it("a link that matches the task already shown selects nothing again", () => {
        const shown = { id: 13, project: { projectId: 2 } };

        expect(followTaskLink(shown)).not.toHaveBeenCalled();
    });
});
