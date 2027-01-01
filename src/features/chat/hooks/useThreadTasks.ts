import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../../context/authState";
import { ChatManagementState } from "../../../hooks/chats/useChatManagement";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { TaskManagementState } from "../../../hooks/tasks/useTaskManagement";
import { UserProps } from "../../../types/admin";
import { TaskProps } from "../../../types/tasks";
import { loadSpecificTask } from "../../tasks/services/loadSpecificTask";
import { loadTasksByThreadId } from "../../tasks/services/loadTasksByThreadId";
import { onTaskMetadataSaved } from "../../tasks/services/taskEvents";

type UseThreadTasksArgs = {
    myself: UserProps;
    /** The pane-level chat state — pass the possibly-overridden `useCM`
     *  prop (the UrlLinkModal mounts ThreadPane against modal-local
     *  chat state), never the raw hook. */
    useCM: ChatManagementState;
    useTM: TaskManagementState;
    /** ChatContext's thread-task id slot (modal-safe: the modal provides
     *  its own). Written when the server lookup finds a task the thread
     *  messages didn't reveal. */
    currentThreadTaskId: number;
    setCurrentThreadTaskId: (id: number) => void;
};

const PM = 3;

/**
 * The tasks (and milestones' backing tasks) behind the open thread, oldest
 * first, for the thread header.
 *
 * - **A DM / GM / MDM thread** can be the origin of several tasks (MIP-653).
 *   The server's link (`TaskMaster.thread_id`) is the truth, so one request by
 *   thread returns every one this person may open. A thread whose card names a
 *   task that the link does not is looked up by id instead.
 * - **A PM thread** IS one task's thread: looked up by id.
 *
 * The list is read again when a task card is added to the thread (made here or
 * by another member), after a task's fields were saved, and on `reload`. A
 * failed read keeps what is shown.
 */
export const useThreadTasks = ({
    myself,
    useCM,
    useTM,
    currentThreadTaskId,
    setCurrentThreadTaskId,
}: UseThreadTasksArgs): { tasks: TaskProps[]; reload: () => void } => {
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const [loaded, setLoaded] = useState<{ key: string | null; tasks: TaskProps[] }>({
        key: null,
        tasks: [],
    });
    const [revision, setRevision] = useState(0);
    const reload = useCallback(() => setRevision((n) => n + 1), []);

    const thread = useCM.currentThreadChat;
    const threadKey = thread?.threadId != null ? String(thread.threadId) : null;
    const chatType = thread?.chatType;
    const chatId = thread?.chatId != null ? String(thread.chatId) : null;
    const isPm = chatType === PM;
    // Thread-declared task (root/card metadata). In a project chat, else the context slot; elsewhere
    // the slot may still hold the thread that was open before.
    const declared = thread?.taskId != null && thread.taskId > 0 ? thread.taskId : null;
    const knownTaskId = declared ?? (isPm && currentThreadTaskId > 0 ? currentThreadTaskId : null);
    // What a new read is for: in a project chat another task, elsewhere another card, or a task
    // just made here whose card is still on its way.
    const cards = isPm
        ? String(knownTaskId)
        : [
              declared,
              ...new Set(
                  (thread?.messages ?? [])
                      .filter((m) => m.taskExist && m.taskId != null)
                      .map((m) => m.taskId)
              ),
          ].join(",");
    const latest = useLatestRef({
        hasLoaded: loaded.key === threadKey,
        knownTaskId,
        myself,
        setCurrentThreadTaskId,
        thread,
        useCM,
        useTM,
    });

    useEffect(() => {
        const token = getToken();
        if (!token || !threadKey || chatType === undefined || chatId === null) return;
        let cancelled = false;
        const { hasLoaded, knownTaskId, myself, setCurrentThreadTaskId, thread, useCM, useTM } =
            latest.current;

        const loadKnown = async (): Promise<TaskProps[] | null> => {
            if (knownTaskId == null) return [];
            const row = useTM.allTasks.find((t) => String(t.id) === String(knownTaskId));
            // PM threads live in the project's channel; the host chat
            // carries the project (both on the page and in the modal).
            const projectId =
                thread?.project?.projectId ||
                useCM.currentMainChat?.project?.projectId ||
                row?.projectId;
            if (projectId == null) return [];
            const found: TaskProps[] | undefined = await loadSpecificTask(
                myself,
                projectId,
                knownTaskId,
                token
            );
            return found?.[0] ? [found[0]] : [];
        };

        void (async () => {
            let tasks: TaskProps[] | null;
            if (isPm) {
                tasks = await loadKnown();
            } else {
                tasks = await loadTasksByThreadId(myself, chatType, chatId, threadKey, token);
                // No link, or no answer and nothing to show yet: the task the card names,
                // which may be stored on this device.
                if (!cancelled && (tasks ? tasks.length === 0 : !hasLoaded)) {
                    tasks = await loadKnown();
                }
            }
            if (cancelled || tasks === null) return;
            setLoaded({ key: threadKey, tasks });
            const first = Number(tasks[0]?.id);
            if (knownTaskId == null) setCurrentThreadTaskId(first > 0 ? first : -1);
        })();

        return () => {
            cancelled = true;
        };
    }, [threadKey, cards, chatType, chatId, isPm, revision, getToken, sessionKey, latest]);

    // Another thread's tasks are never shown while this one's load.
    const tasks = loaded.key === threadKey ? loaded.tasks : NONE;
    const listed = useRef(0);
    listed.current = isPm ? 0 : tasks.length;
    useEffect(
        () =>
            onTaskMetadataSaved(() => {
                if (listed.current > 0) reload();
            }),
        [reload]
    );

    return { tasks, reload };
};

const NONE: TaskProps[] = [];
