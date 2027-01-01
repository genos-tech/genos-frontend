import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";

import { ConfirmDialog } from "../../components/ui/modal/ConfirmDialog";
import { useTranslation } from "../../i18n";

type Props = {
    projectName: string;
    /** Returns the archive call: the dialog shows progress until it ends, then closes. */
    onConfirm: () => Promise<unknown>;
    onClose: () => void;
};

/**
 * "Archive this project?", asked by the project menu (MIP-3841). Nothing is removed, so the
 * confirm button is not red; focus still starts on Cancel, so a reflex Enter changes nothing.
 */
export const ArchiveProjectDialog = ({ projectName, onConfirm, onClose }: Props) => {
    const { t } = useTranslation();
    return (
        <ConfirmDialog
            cancelLabel={t.common.actions.cancel}
            confirmLabel={t.common.archive.archiveAction}
            description={t.common.archive.archiveInsteadHint}
            entityName={projectName}
            icon={<ArchiveOutlinedIcon />}
            title={t.common.archive.archiveProjectTitle}
            closeOnConfirm
            focusCancel
            open
            onClose={onClose}
            onConfirm={onConfirm}
        />
    );
};
