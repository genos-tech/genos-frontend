// The "ask your AI app" part of a note's or a task description's comments (MIP-4343): the line
// under a comment that asks, with the asker's own buttons.
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useThreads } from "@blocknote/react";
import { Box } from "@mui/joy";

import { TaskAiAskStrip } from "../../../features/tasks/components/contents/base/sub/TaskAiAskStrip";
import { useCommentAiAsks } from "../../../features/tasks/hooks/useCommentAiAsks";
import {
    holdsAiMention,
    type CommentAiAsk,
    type CommentAskTarget,
} from "../../../features/tasks/services/commentAiAsks";
import { useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";

type Value = ReturnType<typeof useCommentAiAsks> & { resolved: Set<string> };

const CommentAiAsksContext = createContext<Value | null>(null);

/** Inside the note's editor view: it reads the threads to know when there is something to ask. */
export const CommentAiAsksProvider = ({
    target,
    children,
}: {
    target: CommentAskTarget;
    children: ReactNode;
}) => {
    const threads = useThreads();
    const { wanted, refreshKey, resolved } = useMemo(() => {
        let wanted = false;
        const ids: string[] = [];
        const resolved = new Set<string>();
        threads.forEach((thread) => {
            thread.comments.forEach((comment) => {
                if (!comment.body || !holdsAiMention(comment.body)) return;
                wanted = true;
                if (thread.resolved) resolved.add(comment.id);
            });
            // A reply or a deletion can finish or remove an ask.
            ids.push(`${thread.id}:${thread.comments.length}:${thread.resolved ? 1 : 0}`);
        });
        return { wanted, refreshKey: wanted ? ids.sort().join() : "", resolved };
    }, [threads]);
    const asks = useCommentAiAsks(target, wanted, refreshKey);
    const value = useMemo(() => ({ ...asks, resolved }), [asks, resolved]);
    return <CommentAiAsksContext.Provider value={value}>{children}</CommentAiAsksContext.Provider>;
};

/** What goes under one comment of a thread, if it asked. */
export const CommentAiAskLine = ({ commentId }: { commentId: string }) => {
    const { t } = useTranslation(withTasks);
    const asks = useContext(CommentAiAsksContext);
    const ask = asks?.byComment.get(commentId);
    if (!asks || !ask) return null;
    const over = asks.resolved.has(commentId) && (ask.state === "waiting" || ask.state === "seen");
    const shown: CommentAiAsk = over ? { ...ask, state: "closed" } : ask;
    return (
        <Box sx={{ px: 1.5, pb: 0.5, minWidth: 0 }}>
            <TaskAiAskStrip
                ask={shown}
                closedWords={over ? t.tasks.aiAsk.closedThread : undefined}
                failed={asks.failedId === ask.askId}
                onAct={(a, action) => asks.act(a.askId, action)}
            />
        </Box>
    );
};
