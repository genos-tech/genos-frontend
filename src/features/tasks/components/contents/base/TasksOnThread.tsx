import { useEffect, useState } from "react";
import { Box, Typography } from "@mui/joy";

import { useAuth } from "../../../../../context/authState";
import { useUrlLinkModal } from "../../../../../hooks/common/UrlLinkModalContext";
import { useTokenSession } from "../../../../../hooks/common/useTokenSession";
import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { focusRing, g } from "../../../../../theme/tokens";
import { UserProps } from "../../../../../types/admin";
import { TaskProps } from "../../../../../types/tasks";
import { loadTasksByThreadId } from "../../../services/loadTasksByThreadId";
import { taskHref, TaskLine } from "../../TaskLine";

type TasksOnThreadProps = {
    myself: UserProps;
    thread: { chatType: number; chatId: string; threadId: string };
};

/**
 * In the new-task form of a thread: the tasks it already has, so nobody files one twice (MIP-653).
 * A row opens the task in a dialog over the form, which keeps what is typed. Nothing is shown for
 * a thread with no task, or when they could not be read: the form works without them.
 */
export const TasksOnThread = ({ myself, thread }: TasksOnThreadProps) => {
    const { t } = useTranslation(withTasks);
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const urlLinkModal = useUrlLinkModal();
    const [tasks, setTasks] = useState<TaskProps[]>([]);
    const { chatType, chatId, threadId } = thread;
    const { teamId } = myself;

    useEffect(() => {
        let cancelled = false;
        void loadTasksByThreadId(
            { teamId } as UserProps,
            chatType,
            chatId,
            threadId,
            getToken()
        ).then((found) => {
            if (!cancelled) setTasks(found ?? []);
        });
        return () => {
            cancelled = true;
        };
    }, [chatType, chatId, threadId, teamId, getToken, sessionKey]);

    if (tasks.length === 0) return null;
    return (
        <Box data-testid="tasks-on-thread" sx={{ px: 2.5, pt: 2 }}>
            <Typography
                component="h3"
                id="tasks-on-thread-label"
                level="body-xs"
                sx={{ mb: 0.75, color: g.text.secondary, fontWeight: 500 }}
            >
                {t.tasks.createForm.alreadyOnThread}
            </Typography>
            <Box
                aria-labelledby="tasks-on-thread-label"
                component="ul"
                sx={{
                    m: 0,
                    p: 0,
                    listStyle: "none",
                    maxHeight: 180,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    background: g.surface.default,
                    border: `1px solid ${g.border.default}`,
                    borderRadius: g.radius.md,
                }}
            >
                {tasks.map((task) => {
                    const href = taskHref(task);
                    return (
                        <Box
                            key={task.id}
                            component="li"
                            sx={{
                                borderBottom: `1px solid ${g.border.subtle}`,
                                "&:last-of-type": { borderBottom: 0 },
                            }}
                        >
                            <Box
                                component="button"
                                disabled={!href || !urlLinkModal}
                                type="button"
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    width: "100%",
                                    minHeight: g.row.current,
                                    px: 1.5,
                                    font: "inherit",
                                    textAlign: "start",
                                    background: "transparent",
                                    border: 0,
                                    cursor: "pointer",
                                    "&:hover": { background: g.hover },
                                    "&:disabled": { cursor: "default", background: "transparent" },
                                    "&:focus-visible": { ...focusRing, outlineOffset: "-2px" },
                                }}
                                onClick={() => href && urlLinkModal?.openModalByHref(href)}
                            >
                                <TaskLine task={task} />
                            </Box>
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
};
