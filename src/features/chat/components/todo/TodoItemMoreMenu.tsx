import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EventRepeatRoundedIcon from "@mui/icons-material/EventRepeatRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import LocalOfferRoundedIcon from "@mui/icons-material/LocalOfferRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import SubdirectoryArrowRightRoundedIcon from "@mui/icons-material/SubdirectoryArrowRightRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { Box, Dropdown, IconButton, MenuButton } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import {
    MenuDivider,
    MenuGroupLabel,
    MenuRow,
    MenuSurface,
} from "../../../../components/ui/MoreMenu";
import { useTranslation } from "../../../../i18n";
import { TodoCategoryProps } from "../../../../types/chat";
import { useTodoDialogLayer } from "./todoHostLayerHooks";
import { TodoTagMenuRows } from "./TodoTagMenuRows";

interface TodoItemMoreMenuProps {
    // Child rows get a Delete-only menu: subitems have no own deep link
    // and inherit the parent's tag (the view cascades tag changes).
    isChild: boolean;
    categories: TodoCategoryProps[];
    currentCategoryId: number | null;
    onSelectCategory: (categoryId: number | null) => void;
    onCreateCategory: (name: string) => Promise<TodoCategoryProps | undefined>;
    // Opens the manage-tags dialog (MIP-1652). Absent where the host has none, which leaves the
    // row out.
    onManageTags?: () => void;
    onCopyLink: () => void;
    linkCopied: boolean;
    // Opens the "remind me about this to-do" picker. Offered on child rows
    // too — a step of a task is still a thing you can forget — but NOT on a
    // completed one: the server refuses a reminder there, and a nudge about
    // something already dealt with is the noise that gets notifications
    // switched off. `undefined` hides the item.
    onRemindMe?: () => void;
    // "Reminder: 15:00" when one is pending, so the menu answers "when?"
    // without making the user open the picker to find out. Null → the
    // generic "Remind me…".
    reminderLabel?: string | null;
    // Opens the "create a task from this to-do" modal. Top-level rows
    // only, matching the other row-scoped actions above — a subitem is
    // part of its parent's item, not a candidate for its own task.
    onCreateTask: () => void;
    onDelete: () => void;
    // Mobile only: the notes toggle and "add subitem" are inline icon
    // buttons on desktop, but a phone row can't carry five of them, so
    // they fold in here as the first two items. `undefined` on desktop
    // (where the inline buttons are still shown) hides them, keeping one
    // affordance per action rather than two competing ones.
    onToggleNotes?: () => void;
    notesExpanded?: boolean;
    onAddSubitem?: () => void;
    // Carries the to-do over to tomorrow — the leftovers of a day. Absent
    // on a row where it would be a no-op or a lie: a to-do already ON
    // tomorrow, and a subitem (whose day is its parent's, so the server
    // refuses a lone child — the parent's menu is where this belongs).
    onMoveToTomorrow?: () => void;
    // Opens the "Move to a day…" calendar (MIP-3411). Absent on a subitem (its day is its
    // parent's) and where the host does not wire the move up. Unlike Move to tomorrow it is
    // offered on a to-do that is already on tomorrow: the calendar excludes only its own day.
    onMoveToDay?: () => void;
}

// Consolidates the row's secondary actions (copy link, tag picker,
// delete) behind one ⋮ trigger — five inline icon buttons per row was
// too noisy. The tag picker (formerly the standalone CategoryPickerMenu
// trigger) lives inline in this menu as its own section: the tag list
// plus the create-new-tag input.
export const TodoItemMoreMenu = (props: TodoItemMoreMenuProps) => {
    const {
        isChild,
        categories,
        currentCategoryId,
        onSelectCategory,
        onCreateCategory,
        onManageTags,
        onCopyLink,
        linkCopied,
        onRemindMe,
        reminderLabel,
        onCreateTask,
        onDelete,
        onToggleNotes,
        notesExpanded,
        onAddSubitem,
        onMoveToTomorrow,
        onMoveToDay,
    } = props;
    const { t } = useTranslation();
    // Inside the to-do modal the menu opens above it (MIP-1047).
    const layer = useTodoDialogLayer();
    return (
        <Dropdown>
            <AppTooltip title={t.chat.todoPane.moreOptions}>
                <MenuButton
                    aria-label={t.chat.todoPane.moreOptions}
                    slots={{ root: IconButton }}
                    slotProps={{
                        root: {
                            size: "sm",
                            variant: "plain",
                            sx: { borderRadius: "6px" },
                        },
                    }}
                >
                    <MoreVertRoundedIcon sx={{ fontSize: 16 }} />
                </MenuButton>
            </AppTooltip>
            <MenuSurface placement="bottom-end" sx={{ minWidth: 200 }} zIndex={layer}>
                {/* Mobile-only row actions, folded in from the inline icon
                    strip. They lead because they act on THIS row's content
                    (its notes, its steps) rather than on the row as an
                    object, and the divider keeps that distinction. */}
                {onToggleNotes && (
                    <MenuRow
                        icon={
                            notesExpanded ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />
                        }
                        onClick={onToggleNotes}
                    >
                        {notesExpanded
                            ? t.chat.todoPane.collapseNotes
                            : t.chat.todoPane.expandNotes}
                    </MenuRow>
                )}
                {onAddSubitem && (
                    <MenuRow icon={<SubdirectoryArrowRightRoundedIcon />} onClick={onAddSubitem}>
                        {t.chat.todoPane.addSubitem}
                    </MenuRow>
                )}
                {(onToggleNotes || onAddSubitem) && <MenuDivider />}
                {/* From here the order is the shared one (moreMenuOrder.ts):
                    share, personal, create, organize, delete. */}
                {!isChild && (
                    <MenuRow icon={<LinkRoundedIcon />} onClick={onCopyLink}>
                        {linkCopied ? t.chat.todoPane.linkCopied : t.chat.todoPane.copyLink}
                    </MenuRow>
                )}
                {/* Offered on every open row including children: a to-do you
                    have to remember to look at is the case this whole feature
                    exists for. `selected` marks a pending one so the state is
                    visible before reading the label. */}
                {onRemindMe && (
                    <MenuRow
                        icon={<NotificationsActiveRoundedIcon />}
                        mark="dot"
                        selected={Boolean(reminderLabel)}
                        onClick={onRemindMe}
                    >
                        {reminderLabel ?? t.chat.todoPane.remindMe.menu}
                    </MenuRow>
                )}
                {/* Next to the reminder, not down with create-task: both of
                    these answer "not now" about the same to-do — nudge me
                    later, or carry it to tomorrow — whereas create-task
                    takes the to-do somewhere else. */}
                {onMoveToTomorrow && (
                    <MenuRow icon={<EventRepeatRoundedIcon />} onClick={onMoveToTomorrow}>
                        {t.chat.todoPane.moveToTomorrow}
                    </MenuRow>
                )}
                {onMoveToDay && (
                    <MenuRow icon={<CalendarMonthRoundedIcon />} onClick={onMoveToDay}>
                        {t.chat.todoPane.moveToDay.menu}
                    </MenuRow>
                )}
                {!isChild && (
                    <MenuRow icon={<TaskAltRoundedIcon />} onClick={onCreateTask}>
                        {t.chat.todoPane.createTask.menu}
                    </MenuRow>
                )}
                {!isChild && (
                    <>
                        <MenuDivider />
                        {/* Tag section — the old CategoryPickerMenu content,
                            inlined. Selecting closes the menu; typing in the
                            create input keeps it open (it's not a MenuItem). */}
                        <MenuGroupLabel>
                            <Box sx={{ alignItems: "center", display: "flex", gap: 0.5 }}>
                                <LocalOfferRoundedIcon sx={{ fontSize: 12 }} />
                                {t.chat.todoPane.tag}
                            </Box>
                        </MenuGroupLabel>
                        <TodoTagMenuRows
                            categories={categories}
                            currentCategoryId={currentCategoryId}
                            onCreateCategory={onCreateCategory}
                            onManageTags={onManageTags}
                            onSelectCategory={onSelectCategory}
                        />
                        <MenuDivider />
                    </>
                )}
                <MenuRow icon={<DeleteOutlineRoundedIcon />} danger onClick={onDelete}>
                    {t.chat.todoPane.delete}
                </MenuRow>
            </MenuSurface>
        </Dropdown>
    );
};
