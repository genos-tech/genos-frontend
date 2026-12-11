import { useEffect, useState, useSyncExternalStore } from "react";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import { Chip } from "@mui/joy";

import type { MoreMenuItem } from "../../../components/ui/MoreMenu";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import { ModalRemindMe } from "../../chat/components/modals/ModalRemindMe";
import { formatReminderTime } from "../../chat/utils/reminderPresets";
import {
    cancelTaskReminder,
    ensureTaskReminders,
    setTaskReminder,
    subscribeTaskReminders,
    taskReminderAt,
} from "./taskReminderStore";

/**
 * "Remind me…" for a task or milestone header (MIP-3058): the ⋮ menu item, the chip shown once a
 * reminder is set, and the dialog both open. `taskId` is null where it is not offered (a draft);
 * a milestone passes its backing task.
 */
export const useTaskReminder = (
    userId: string,
    taskId: number | string | null | undefined,
    hostZIndex?: number
) => {
    const { accessToken } = useAuth();
    const { t, locale } = useTranslation();
    const id = taskId == null || taskId === "" ? null : Number(taskId);
    const offered = id != null && id > 0 && !!accessToken;
    // Which task the dialog is open for: switching tasks under it closes it.
    const [openFor, setOpenFor] = useState<number | null>(null);
    const remindAt = useSyncExternalStore(subscribeTaskReminders, () => taskReminderAt(id));

    useEffect(() => {
        if (offered && userId) ensureTaskReminders(userId, accessToken);
    }, [offered, userId, accessToken]);

    const label = remindAt
        ? fmt(t.chat.messageActions.reminderSetFor, {
              time: formatReminderTime(new Date(remindAt), locale),
          })
        : t.chat.messageActions.remindMe;
    const open = () => setOpenFor(id);

    const menuItem: MoreMenuItem = {
        id: "remindMe",
        kind: "remindMe",
        label,
        icon: <NotificationsActiveRoundedIcon sx={{ fontSize: 18 }} />,
        visible: offered,
        onClick: open,
    };

    const chip =
        offered && remindAt ? (
            <Chip
                size="sm"
                startDecorator={<NotificationsActiveRoundedIcon sx={{ fontSize: 14 }} />}
                sx={{ color: g.accent.text, "--Icon-color": g.accent.text, flexShrink: 0 }}
                variant="soft"
                onClick={open}
            >
                {label}
            </Chip>
        ) : null;

    const dialog =
        offered && openFor === id ? (
            <ModalRemindMe
                description={t.chat.remindMe.descriptionTask}
                remindAt={remindAt}
                zIndex={hostZIndex != null ? hostZIndex + 10 : undefined}
                open
                onClose={() => setOpenFor(null)}
                onCommit={(at) => setTaskReminder(accessToken, id, at)}
                onRemove={() => cancelTaskReminder(accessToken, id)}
            />
        ) : null;

    return { menuItem, chip, dialog };
};
