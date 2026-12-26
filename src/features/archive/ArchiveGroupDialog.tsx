import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";

import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { useTranslation } from "../../i18n";

type Props = {
    groupName: string;
    onConfirm: () => void;
    onClose: () => void;
    /** Above the surface that asks. */
    zIndex: number;
};

/**
 * "Archive this group?", asked by the group's profile (MIP-3874). Nothing is removed, so the
 * confirm button is not red; focus starts on Cancel, so a reflex Enter changes nothing.
 */
export const ArchiveGroupDialog = ({ groupName, onConfirm, onClose, zIndex }: Props) => {
    const { t } = useTranslation();
    return (
        <ConfirmDialog
            cancelLabel={t.common.actions.cancel}
            confirmLabel={t.common.archive.archiveAction}
            description={t.common.archive.archiveInsteadHint}
            entityName={groupName}
            icon={<ArchiveOutlinedIcon />}
            title={t.common.archive.archiveGroupTitle}
            zIndex={zIndex}
            focusCancel
            open
            onClose={onClose}
            onConfirm={onConfirm}
        />
    );
};
