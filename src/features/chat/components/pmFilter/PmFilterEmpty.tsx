import { Box } from "@mui/joy";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { useTranslation } from "../../../../i18n";
import type { PmCardFilterHandle } from "../../hooks/usePmCardFilter";
import { DEFAULT_PM_FILTER_STATE } from "../../utils/pmCardFilter";

/** What the chat shows when the filter keeps none of its cards. */
export const PmFilterEmpty = ({ handle }: { handle: PmCardFilterHandle }) => {
    const { t } = useTranslation();
    const words = t.chat.pmFilter;
    return (
        <Box data-testid="pm-filter-empty" sx={{ display: "flex", flex: 1, minHeight: 0 }}>
            <EmptyState
                body={words.emptyHint}
                data-empty="pm-filter"
                title={words.emptyTitle}
                action={{
                    label: words.showAll,
                    onClick: () => handle.setState(DEFAULT_PM_FILTER_STATE),
                }}
                fill
            />
        </Box>
    );
};
