import LockOutlineIcon from "@mui/icons-material/LockOutline";
import LoginIcon from "@mui/icons-material/Login";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";
import { Sheet } from "@mui/joy";

import { EmptyState } from "../../../../../components/ui/feedback/EmptyState";
import { ErrorState } from "../../../../../components/ui/feedback/ErrorState";
import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import type { TaskLinkUnavailableVariant } from "../../../utils/taskLinkUnavailable";

// The task pane when the requested task did not open (MIP-2957): a clear state in place of a
// loader that never ends. The same footprint as `TaskPaneLoading` / `TaskPaneError` (minHeight
// 500 from `md`, edge to edge below it), so nothing reflows. Which variant to show is decided
// by `taskLinkUnavailableVariant`; the wording must not confirm that a task exists to a person
// who may not see it (notFound reads the same for a hidden project and for a missing task).

type TaskLinkUnavailableProps = {
    variant: TaskLinkUnavailableVariant;
    /** The Join action of a public project. Without it the panel still explains. */
    onJoin?: () => void;
    onRetry: () => void;
};

export const TaskLinkUnavailable = ({ variant, onJoin, onRetry }: TaskLinkUnavailableProps) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.preview.linkUnavailable;

    return (
        <Sheet
            data-pane="task-unavailable"
            data-variant={variant}
            sx={{
                flex: 1,
                minHeight: { xs: 0, md: 500 },
                borderRadius: { xs: 0, md: g.radius.lg },
                p: 0,
                overflow: "hidden",
                background: g.surface.default,
                border: { xs: "none", md: `1px solid ${g.border.default}` },
                boxShadow: { xs: "none", md: g.shadow.md },
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                px: 3,
            }}
        >
            {variant === "loadFailed" ? (
                <ErrorState
                    data-error="task-link"
                    title={text.loadFailed.title}
                    onRetry={onRetry}
                />
            ) : variant === "notMember" ? (
                <EmptyState
                    body={text.notMember.body}
                    data-empty="task-link-not-member"
                    icon={<LockOutlineIcon />}
                    title={text.notMember.title}
                    action={
                        onJoin
                            ? { label: text.notMember.join, onClick: onJoin, icon: <LoginIcon /> }
                            : undefined
                    }
                />
            ) : variant === "noAccess" ? (
                <EmptyState
                    body={text.noAccess.body}
                    data-empty="task-link-no-access"
                    icon={<LockOutlineIcon />}
                    title={text.noAccess.title}
                />
            ) : (
                <EmptyState
                    body={text.notFound.body}
                    data-empty="task-link-not-found"
                    icon={<SearchOffRoundedIcon />}
                    title={text.notFound.title}
                />
            )}
        </Sheet>
    );
};
