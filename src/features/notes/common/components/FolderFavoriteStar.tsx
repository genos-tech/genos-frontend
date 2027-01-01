import StarOutlineRoundedIcon from "@mui/icons-material/StarOutlineRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import { IconButton } from "@mui/joy";

import { NAV_KEEP_CLASS } from "../../../../components/ui/nav/navStyles";
import { useBusyAction } from "../../../../hooks/common/useBusyAction";
import { useTranslation } from "../../../../i18n";
import { g } from "../../../../theme/tokens";
import { NoteSidebarRowNM } from "./noteSidebarSlices";

// A folder row's favorite star (MIP-747): always shown once starred
// (NAV_KEEP_CLASS opts it out of the row's action fade), otherwise revealed
// with the row's other actions on hover or focus, and always visible on touch.
export const FolderFavoriteStar = ({
    folderId,
    useNM,
}: {
    folderId: number;
    useNM: NoteSidebarRowNM;
}) => {
    const { t } = useTranslation();
    const isFavorited = useNM.isFolderFavorited(folderId);
    const saving = useBusyAction();
    return (
        <IconButton
            className={isFavorited ? NAV_KEEP_CLASS : undefined}
            data-testid={`folder-favorite-${folderId}`}
            loading={saving.busy}
            size="sm"
            variant="plain"
            aria-label={
                isFavorited ? t.notes.sidebar.removeFromFavorites : t.notes.sidebar.addToFavorites
            }
            sx={{
                minWidth: 20,
                minHeight: 20,
                borderRadius: g.radius.xs,
                "--IconButton-size": "20px",
            }}
            onClick={(e) => {
                e.stopPropagation();
                void saving.run(async () => useNM.toggleFolderFavorite(folderId));
            }}
        >
            {isFavorited ? (
                <StarRoundedIcon sx={{ fontSize: 14, color: g.warning.solid }} />
            ) : (
                <StarOutlineRoundedIcon sx={{ fontSize: 14, color: g.text.tertiary }} />
            )}
        </IconButton>
    );
};
