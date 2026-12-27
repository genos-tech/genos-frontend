import { memo } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";

import { NavItem } from "../../../../components/ui/nav/NavItem";
import { useTranslation } from "../../../../i18n";
import { NoteListItem } from "../../common/components/NoteListItem";
import { NoteSidebarRowNM } from "../../common/components/noteSidebarSlices";
import { BaseNoteTreeNode } from "../../common/types/noteTypes";

interface ChildNoteCreatorProps {
    node: BaseNoteTreeNode;
    useNM: NoteSidebarRowNM;
}

export const ChildNoteCreator = memo(function ChildNoteCreator({
    node,
    useNM,
}: ChildNoteCreatorProps) {
    const { t } = useTranslation();

    const handleCreateChildNote = () => {
        if (node.noteType === 1) {
            useNM.handleCreateNewMyNote(node.noteId);
        } else if (node.noteType === 2) {
            useNM.handleCreateNewTaskNote(node.noteId, node.projectId, node.taskId);
        } else if (node.noteType === 3) {
            useNM.handleCreateNewChatNote(
                node.noteId,
                node.chatType,
                node.chatId,
                node.isThread,
                node.threadId
            );
        }
    };

    return (
        <NoteListItem sx={{ p: 0 }} nested>
            <NavItem
                as="div"
                icon={<AddRoundedIcon />}
                label={t.notes.sidebar.addSubNote}
                variant="dashed"
                onClick={handleCreateChildNote}
            />
        </NoteListItem>
    );
});
