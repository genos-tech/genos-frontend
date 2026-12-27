import { memo } from "react";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import { IconButton } from "@mui/joy";

import { NavItem } from "../../../../components/ui/nav/NavItem";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { useTranslation } from "../../../../i18n";
import { g } from "../../../../theme/tokens";
import { ChatNoteMetaProps, MyNoteMetaProps, TaskNoteMetaProps } from "../../../../types/notes";
import { useNoteRowTags } from "../../tags/noteTagsStore";
import { withNoteTags } from "../../tags/withNoteTags";
import { useActiveNoteTab } from "../context/ActiveNoteTabContext";
import { NOTE_ROW } from "../context/noteItemContext";
import { useNoteUnread } from "../context/noteUnreadState";
import { isHtmlNote } from "../utils/htmlNote";
import { isNoteOpen } from "../utils/openNote";
import { HtmlNoteChipFor } from "./HtmlNoteChip";
import { NoteKindIcon } from "./noteOrigin";
import { NoteSidebarRowNM } from "./noteSidebarSlices";
import { NoteUnreadDot } from "./NoteUnreadDot";

interface FavoriteNoteItemProps {
    note: MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps;
    noteType: number;
    useNM: NoteSidebarRowNM & Partial<Pick<NoteManagementState, "tabsApi">>;
    /** The open tab, passed in so a memoized row sees it change (MIP-2379). */
    activeTab?: Parameters<typeof isNoteOpen>[0];
    /** Where the note lives, without its space's own name (the group above already says it). */
    locate?: (noteType: number, note: FavoriteNoteItemProps["note"]) => string | null;
}

/**
 * One favorite. Favorites are grouped under a header that carries the family's icon, so the
 * row wears the same document glyph as a note in the tree, and its second line names the
 * place inside that family (a folder, a task, a chat) (MIP-1429).
 */
function FavoriteNoteItemComponent({
    note,
    noteType,
    useNM,
    activeTab,
    locate,
}: FavoriteNoteItemProps) {
    const { t } = useTranslation();
    const { isUnread, markRead } = useNoteUnread();
    const hasUnread = isUnread(noteType, note.noteId);
    // MIP-3276: the first tag and a "+N", on the second line.
    const tags = useNoteRowTags(noteType, note.noteId);

    const contextTab = useActiveNoteTab();
    const isSelected = isNoteOpen(
        activeTab ?? contextTab ?? useNM.tabsApi?.activeTab,
        noteType,
        note.noteId
    );

    const handleClick = () => {
        useNM.setCurrentNoteType(noteType);
        localStorage.setItem("lastOpenNoteType", String(noteType));
        useNM.loadNote(noteType, note.noteId, -1);
        if (hasUnread) markRead(noteType, note.noteId);
    };

    const handleRemoveFavorite = async (e: React.MouseEvent) => {
        e.stopPropagation();
        await useNM.toggleFavorite(note.noteId, noteType);
    };

    const subLabel = locate?.(noteType, note) ?? null;
    // The HTML chip (MIP-2316) sits before the unread dot; the title truncates before both.
    const trailing =
        isHtmlNote(note) || hasUnread ? (
            <>
                <HtmlNoteChipFor note={note} />
                {hasUnread && <NoteUnreadDot />}
            </>
        ) : undefined;

    return (
        <NavItem
            {...NOTE_ROW}
            icon={<NoteKindIcon note={note} />}
            label={note.title || t.notes.defaults.untitled}
            lines={subLabel || tags.length > 0 ? 2 : 1}
            secondary={withNoteTags(subLabel, tags)}
            selected={isSelected}
            trailing={trailing}
            unread={hasUnread}
            // Remove-from-favorites: hover-revealed on desktop, always visible
            // on touch.
            actions={
                <IconButton
                    aria-label={t.notes.sidebar.removeFromFavorites}
                    className="favorite-remove-btn"
                    size="sm"
                    variant="plain"
                    sx={{
                        minWidth: 20,
                        minHeight: 20,
                        borderRadius: g.radius.xs,
                        "--IconButton-size": "20px",
                    }}
                    onClick={handleRemoveFavorite}
                >
                    <StarRoundedIcon sx={{ fontSize: 14, color: g.warning.solid }} />
                </IconButton>
            }
            onClick={handleClick}
        />
    );
}

export const FavoriteNoteItem = memo(FavoriteNoteItemComponent);
