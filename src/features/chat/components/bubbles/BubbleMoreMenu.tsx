// `simple-import-sort` and the prettier import-sort plugin disagree on
// the order of `react` vs `@mui/...`. Prettier wins (it reformats on
// save); disable simple-import-sort.

import { Dispatch, SetStateAction, useEffect, useState } from "react";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import ReplyRoundedIcon from "@mui/icons-material/ReplyRounded";
import WrapTextIcon from "@mui/icons-material/WrapText";
import { Box } from "@mui/joy";
import { Socket } from "socket.io-client";

import { ForceDeleteDialog } from "../../../../components/ui/modal/ForceDeleteDialog";
import { MoreMenu, MoreMenuItem } from "../../../../components/ui/MoreMenu";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import {
    PinnableBubbleAction,
    useBubbleActionsPreference,
} from "../../../../hooks/common/bubbleActionsPreferenceState";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { TaskManagementState } from "../../../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { channelService } from "../../../../services/channel/channelService";
import { forceDeleteMessage } from "../../../../services/forceDelete";
import { trackPending } from "../../../../services/pending/pendingStore";
import { UserProps } from "../../../../types/admin";
import { ChatProps, FlaggedMessageProps, MessageProps } from "../../../../types/chat";
import { siteUrl } from "../../../../utils/siteUrl";
import { useIsChatArchived } from "../../../archive/archiveState";
import { useMessageReportItems } from "../../../safety/useMessageReportItems";
import { useAskGenosMessageItem } from "../../hooks/useAskGenosMessageItem";
import { useHostingDialog } from "../../hooks/useHostingDialog";
import { useHeldMessagePins } from "../../hooks/useMessagePins";
import { useMessageReminder } from "../../hooks/useMessageReminder";
import { deleteMessage } from "../../services/deleteMessage";
import { changeMessagePin } from "../../utils/messagePins";
import { formatReminderTime } from "../../utils/reminderPresets";
import { reportFlagFailure } from "../../utils/reportFlagFailure";
import { ModalDeleteMessage } from "../modals/ModalDeleteMessage";
import { ModalRemindMe } from "../modals/ModalRemindMe";
import { BubblePinnedActions, PinnedBubbleAction } from "./BubblePinnedActions";
import { splitPinned } from "./bubblePinnedActionsHelpers";
import { MARK_DONE_ACTION, pinnedForFlagState, withMarkDone } from "./markDoneAction";

type BubbleMoreMenuProps = {
    accessToken: string | null;
    chat: ChatProps;
    flaggedMessages: FlaggedMessageProps[];
    message: MessageProps;
    myself: UserProps;
    replyHandler: (e?: React.MouseEvent) => void;
    setCurrentChat: (chat: ChatProps) => void;
    setEditTargetMessage: (value: MessageProps) => void;
    setFlaggedMessages: Dispatch<SetStateAction<FlaggedMessageProps[]>>;
    setIsInEdit: (value: boolean) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    usePM: ProjectManagementState;
    useTM: TaskManagementState;
    isSent: boolean;
    // Per-bubble wrap toggles owned by the parent bubble. Adding/
    // removing the `bn-unwrap-all` / `bn-unwrap-code` class on the
    // bubble's preview wrapper triggers the same CSS rules used by
    // the editor toolbars.
    unwrapAll: boolean;
    setUnwrapAll: (value: boolean) => void;
    unwrapCode: boolean;
    setUnwrapCode: (value: boolean) => void;
    /** Notified while this menu owns something on screen — the menu itself
     *  or a dialog opened from it. The parent keeps the hover toolbar
     *  mounted for as long as this is `true`; see `overlayOpen` below. */
    onMenuOpenChange?: (open: boolean) => void;
    /** Puts this message on the To-Do list (MIP-1433); the same call as the double-click. */
    onAddToTodo?: () => void;
};

const toPinnedAction = (item: MoreMenuItem): PinnedBubbleAction => ({
    active: item.active,
    danger: item.danger,
    icon: item.icon,
    id: item.id as PinnableBubbleAction,
    label: item.label,
    onClick: item.onClick,
});

// Chat type to URL path mapping
const CHAT_TYPE_PATH: Record<number, string> = {
    1: "dm",
    2: "gm",
    3: "pm",
    4: "mdm",
};

export const BubbleMoreMenu = (props: BubbleMoreMenuProps) => {
    const {
        accessToken,
        chat,
        flaggedMessages,
        message,
        myself,
        replyHandler,
        setCurrentChat,
        setEditTargetMessage,
        setFlaggedMessages,
        setIsInEdit,
        socket,
        useCM,
        usePM,
        useTM,
        isSent,
        unwrapAll,
        setUnwrapAll,
        onMenuOpenChange,
        onAddToTodo,
        // `unwrapCode` / `setUnwrapCode` are still on the prop shape
        // (the wrap-code toggle menu item is commented out pending UX
        // review). They are intentionally not destructured here.
    } = props;

    const { t, locale } = useTranslation();
    const [menuOpen, setMenuOpen] = useState(false);
    const [openDeleteMessage, setOpenDeleteMessage] = useState(false);
    const [openForceDelete, setOpenForceDelete] = useState(false);
    const [openRemindMe, setOpenRemindMe] = useState(false);
    const [isFlagged, setIsFlagged] = useState(message.isFlagged || false);
    const reminder = useMessageReminder(message.messageIdWithChatId);
    // "Pin for everyone" (MIP-2487). Held only once the chat's list was read, so a server
    // without the feature offers nothing.
    const messagePins = useHeldMessagePins(chat.chatId);
    const archived = useIsChatArchived(chat);
    const isPinnedForEveryone =
        messagePins?.pins.some((pin) => pin.messageId === message.messageIdWithChatId) ?? false;
    const { pinned } = useBubbleActionsPreference();
    // "Ask Genos about this message" (MIP-1058), by the v3 id; about the selected text when some is
    // selected in this message as the menu opens.
    const askGenos = useAskGenosMessageItem({
        messageId: message.messageIdWithChatId,
        senderName: message.sender.userName,
        tsSent: message.tsSent,
    });

    // This menu — and the dialogs below it — live inside the bubble's
    // hover toolbar, which the parent unmounts as soon as the cursor
    // leaves the bubble. A dialog opened from the menu outlives the menu,
    // and reaching it takes the cursor off the bubble, so reporting only
    // the MENU's state let the dialog be torn out mid-interaction. The
    // reminder dialog made that unmissable: opening the browser's own
    // date picker and moving the mouse towards it closed everything.
    const overlayOpen = menuOpen || openRemindMe || openDeleteMessage || openForceDelete;
    useEffect(() => {
        onMenuOpenChange?.(overlayOpen);
    }, [overlayOpen, onMenuOpenChange]);

    useEffect(() => {
        setIsFlagged(message.isFlagged || false);
    }, [message]);

    const handleFlagClick = () => {
        // v3 owns the flag state end-to-end. `channelService.flagMessage`
        // optimistically writes to `_flagByMessageId`, fires a notify,
        // and the existing v3 subscriptions in `useChatManagement`
        // re-derive `flaggedMessages` and re-adapt the current chat's
        // bubble `isFlagged` flags. No legacy IDB / sidebar plumbing
        // needed here.
        const v3MessageId = message.messageIdWithChatId;
        if (!v3MessageId) {
            return;
        }
        // The service rolls its own store back when the server refuses; this menu keeps a local
        // copy of the state, so it goes back too, and the person is told (MIP-1441).
        const wasFlagged = isFlagged;
        const failed = (action: "flag" | "unflag") => (e: unknown) => {
            setIsFlagged(wasFlagged);
            reportFlagFailure(action, e, "BubbleMoreMenu");
        };
        if (!wasFlagged) {
            void channelService.flagMessage(v3MessageId).catch(failed("flag"));
        } else {
            void channelService.unflagMessage(v3MessageId).catch(failed("unflag"));
        }
        setIsFlagged(!wasFlagged);
    };

    // Finish the flag (MIP-1423): the same call as the Flagged list's Mark done. The flag is
    // kept as done (it moves to the history), unlike "Remove flag", which deletes it.
    const handleMarkDoneClick = () => {
        const v3MessageId = message.messageIdWithChatId;
        if (!v3MessageId) return;
        void channelService.completeFlag(v3MessageId).catch((e) => {
            setIsFlagged(true);
            reportFlagFailure("complete", e, "BubbleMoreMenu");
        });
        setIsFlagged(false);
    };

    const handleReplyClick = () => {
        replyHandler();
    };

    const handleEditClick = () => {
        setIsInEdit(true);
        setEditTargetMessage(message);
    };

    const hostingDialog = useHostingDialog();

    const handleOpenTaskClick = () => {
        if (hostingDialog) {
            hostingDialog.openTask(message.project?.projectId, message.taskId);
            return;
        }
        if (message.taskId !== null) {
            useCM.setIsMainChatVisible(true);
            useCM.setIsThreadVisible(false);
            useTM.setIsTaskPreviewVisible(true);
            useTM.setIsCreatingTask({ ...useTM.isCreatingTask, flag: false });
            useTM.setCurrentPreviewTaskId(message.taskId);

            if (message.project && message.project.projectId) {
                usePM.setCurrentProject(message.project);
            }
        }
    };

    const handleDeleteClick = () => {
        setOpenDeleteMessage(true);
    };

    const handleCopyLinkClick = async () => {
        const typePath = CHAT_TYPE_PATH[chat.chatType];
        if (typePath) {
            // In a project chat a number in the address is a task's, so the link
            // names the message by its id.
            const messageRef = (isProjectChat && message.messageIdWithChatId) || message.messageId;
            const messageUrl = siteUrl(
                `/workspace/chat/${typePath}/${chat.chatId}/message/${messageRef}`
            );
            try {
                await navigator.clipboard.writeText(messageUrl);
            } catch (err) {
                console.error("Failed to copy link:", err);
            }
        }
    };

    const isOwnMessage = message.sender.userId === myself.userId;
    const isSystemMessage = message.sender.isSystemUser === true;
    const isProjectChat = chat.chatType === 3;
    const canDelete = message.numReplies < 2 && isOwnMessage;
    const reportItems = useMessageReportItems(message, message.messageIdWithChatId, isOwnMessage);

    // Keys sorted alphabetically (case-insensitive) per `sort-keys`. Display
    // order comes from `kind` (via `splitPinned`), not from this array.
    const items: MoreMenuItem[] = [
        askGenos.item,
        {
            icon: <OpenInNewRoundedIcon sx={{ fontSize: 18 }} />,
            id: "openTask",
            kind: "openTask",
            label: t.chat.messageActions.openTask,
            onClick: handleOpenTaskClick,
            visible: isProjectChat && isSystemMessage && message.taskId !== null,
        },
        {
            icon: <ReplyRoundedIcon sx={{ fontSize: 18 }} />,
            id: "reply",
            kind: "reply",
            label: isProjectChat
                ? t.chat.messageActions.addCommentToTask
                : t.chat.messageActions.replyInThread,
            onClick: handleReplyClick,
        },
        {
            active: isFlagged,
            icon: <FlagRoundedIcon sx={{ fontSize: 18 }} />,
            id: "flag",
            kind: "flag",
            label: isFlagged
                ? t.chat.messageActions.removeFlag
                : t.chat.messageActions.flagForLater,
            onClick: handleFlagClick,
        },
        {
            // Sits right below the flag: it IS the flag, with a time on it.
            // A set reminder shows the time in the label rather than a
            // generic "Remind me", so the menu answers "when?" without
            // making the user open the picker to find out.
            active: reminder !== null,
            icon: <NotificationsActiveRoundedIcon sx={{ fontSize: 18 }} />,
            id: "remindMe",
            kind: "remindMe",
            label: reminder
                ? fmt(t.chat.messageActions.reminderSetFor, {
                      time: formatReminderTime(new Date(reminder.remindAt), locale),
                  })
                : t.chat.messageActions.remindMe,
            onClick: () => setOpenRemindMe(true),
            // A reminder is keyed by the v3 message id; without one there is
            // nothing to hand back to the user later. Same condition that
            // gates the dialog below, so the item can't open an empty modal.
            visible: Boolean(message.messageIdWithChatId),
        },
        {
            // The other intent: Flag is a message to READ AGAIN, this is one that needs
            // you to DO something. A different glyph (the To-Do list's own checklist, not
            // a flag or a check mark) and no "later" in the label, so the two are not
            // mistaken for each other (MIP-1433).
            divider: true,
            icon: <ChecklistRoundedIcon sx={{ fontSize: 18 }} />,
            id: "addToTodo",
            kind: "addToTodo",
            label: t.chat.messageActions.addToTodo,
            onClick: () => onAddToTodo?.(),
            visible: onAddToTodo !== undefined,
        },
        {
            active: isPinnedForEveryone,
            icon: <PushPinRoundedIcon sx={{ fontSize: 18 }} />,
            id: "pinForEveryone",
            kind: "pinForEveryone",
            label: isPinnedForEveryone
                ? t.chat.pinnedMessages.unpinForEveryone
                : t.chat.pinnedMessages.pinForEveryone,
            // The menu closes on click: the top bar shows the wait (MIP-2919).
            onClick: () =>
                void trackPending(
                    changeMessagePin(
                        chat.chatId,
                        message.messageIdWithChatId!,
                        !isPinnedForEveryone
                    )
                ),
            // A reply also sent to the chat is still a thread reply, which cannot be pinned.
            visible:
                !archived &&
                !message.alsoSentFrom &&
                messagePins != null &&
                Boolean(message.messageIdWithChatId),
        },
        {
            icon: <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />,
            id: "copyLink",
            kind: "copyLink",
            label: t.chat.messageActions.copyMessageLink,
            onClick: handleCopyLinkClick,
        },
        {
            active: unwrapAll,
            icon: <WrapTextIcon sx={{ fontSize: 18 }} />,
            id: "unwrapAll",
            kind: "unwrapAll",
            label: unwrapAll ? t.chat.messageActions.wrapAll : t.chat.messageActions.unwrapAll,
            onClick: () => setUnwrapAll(!unwrapAll),
        },
        // {
        //     id: "unwrapCode",
        //     label: unwrapCode ? t.chat.messageActions.wrapCode : t.chat.messageActions.unwrapCode,
        //     icon: <CodeIcon sx={{ fontSize: 18 }} />,
        //     onClick: () => setUnwrapCode(!unwrapCode),
        //     active: unwrapCode,
        // },
        {
            icon: <EditRoundedIcon sx={{ fontSize: 18 }} />,
            id: "edit",
            kind: "edit",
            label: t.chat.messageActions.editMessage,
            onClick: handleEditClick,
            visible: isOwnMessage,
        },
        {
            danger: true,
            icon: <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />,
            id: "delete",
            kind: "delete",
            label: t.chat.messageActions.deleteMessage,
            onClick: handleDeleteClick,
            visible: canDelete,
        },
        {
            // The real delete (MIP-1584): the sender's own message only, and not one that belongs
            // to a task (its card and comments are deleted through the task).
            danger: true,
            icon: <DeleteForeverRoundedIcon sx={{ fontSize: 18 }} />,
            id: "forceDelete",
            kind: "delete",
            label: t.common.forceDelete.menu,
            onClick: () => setOpenForceDelete(true),
            visible: isOwnMessage && Boolean(message.messageIdWithChatId) && !message.taskId,
        },
        ...reportItems,
    ];

    // Actions the user pinned (Settings → Chat) sit on the toolbar beside the
    // "…"; the rest stay in it. The dialogs below belong to this component,
    // not to the menu, so a pinned Delete / Remind me opens the same ones.
    // While the message is flagged, Mark done takes the flag's toolbar slot and the flag
    // ("Remove flag") stays in the menu, whatever was pinned (MIP-1423).
    const { pinnedItems, menuItems } = splitPinned(items, pinnedForFlagState(pinned, isFlagged));
    const markDone: PinnedBubbleAction | null =
        isFlagged && message.messageIdWithChatId
            ? {
                  icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />,
                  id: MARK_DONE_ACTION,
                  label: t.chat.listItem.completeFlag,
                  onClick: handleMarkDoneClick,
              }
            : null;
    const toolbarActions = withMarkDone(pinnedItems.map(toPinnedAction), markDone);

    return (
        <Box sx={{ position: "relative", display: "flex", alignItems: "center", gap: 0.5 }}>
            <BubblePinnedActions actions={toolbarActions} />
            {/* Nothing left to put in the menu (every offered action is pinned). */}
            {menuItems.length > 0 && (
                <MoreMenu
                    items={menuItems}
                    placement={isSent ? "bottom-end" : "bottom-start"}
                    onOpenChange={(open) => {
                        setMenuOpen(open);
                        askGenos.onMenuOpenChange(open);
                    }}
                />
            )}

            <ModalDeleteMessage
                accessToken={accessToken}
                currentChat={chat}
                flaggedMessages={flaggedMessages}
                isThread={false}
                message={message}
                openDeleteMessage={openDeleteMessage}
                setCurrentChat={setCurrentChat}
                setFlaggedMessages={setFlaggedMessages}
                setOpenDeleteMessage={setOpenDeleteMessage}
                socket={socket}
            />

            {message.messageIdWithChatId && (
                <ForceDeleteDialog
                    description={t.common.forceDelete.messageDescription}
                    kind="message"
                    open={openForceDelete}
                    title={t.common.forceDelete.messageTitle}
                    onClose={() => setOpenForceDelete(false)}
                    onConfirm={async () => {
                        await forceDeleteMessage(accessToken, message.messageIdWithChatId!);
                        // The server's delete is idempotent: this one tells the open chat and the
                        // other members' apps, and clears the local copy.
                        // The erase has succeeded: a failure here must not tell the person that
                        // nothing was removed (the sync clears the local copy anyway, MIP-1943).
                        try {
                            await deleteMessage(
                                accessToken,
                                message.chatType,
                                message.chatId as unknown as string,
                                message.messageIdWithChatId!
                            );
                        } catch {
                            /* already erased on the server */
                        }
                    }}
                />
            )}

            {message.messageIdWithChatId && (
                <ModalRemindMe
                    open={openRemindMe}
                    remindAt={reminder?.remindAt}
                    onClose={() => setOpenRemindMe(false)}
                    onCommit={(at) => channelService.setReminder(message.messageIdWithChatId!, at)}
                    onRemove={() => channelService.cancelReminder(message.messageIdWithChatId!)}
                />
            )}
        </Box>
    );
};
