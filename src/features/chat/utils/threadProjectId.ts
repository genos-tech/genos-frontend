import { ChatProps, ThreadProps } from "../../../types/chat";

type ProjectChat = Pick<ChatProps, "chatId" | "project">;

/**
 * The project of an open thread's task: the thread's own, else its project chat's (cached
 * thread messages may carry none). `undefined` for a chat that belongs to no project.
 */
export const threadProjectId = (
    // `ThreadProps.chatId` is typed `number`; chat lists type the same value as a string.
    chatId: string | number,
    project: ThreadProps["project"],
    chats: readonly (ProjectChat | undefined)[]
): number | undefined =>
    project?.projectId ||
    chats.find((c) => String(c?.chatId) === String(chatId))?.project?.projectId ||
    undefined;
