/**
 * The message that names a thread's task, if one does. In a DM or group chat that is the task's
 * card reply, not the first message.
 */
export const threadTaskMessage = <T extends { taskExist?: boolean; taskId?: number | null }>(
    threadMessages: readonly T[]
): T | undefined => threadMessages.find((m) => m.taskExist && m.taskId != null);
