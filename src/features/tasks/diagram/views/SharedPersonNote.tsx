import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { ViewHint } from "./ViewHint";

/**
 * "How sure is this?", on one person's tasks running at once (MIP-3160): the dates do not queue
 * them, so they may be early. Nothing when nobody's tasks share their days.
 */
export const SharedPersonNote = ({ count }: { count: number }) => {
    const { t } = useTranslation(withTasks);
    const words = t.tasks.diagram.lineMap.sure;
    if (count === 0) return null;
    return (
        <ViewHint hint={fmt(words.shared, { count })} underline>
            <Box component="span" data-testid="shared-person">
                <GroupRoundedIcon
                    aria-hidden="true"
                    sx={{ fontSize: 14, verticalAlign: "-3px", marginInlineEnd: 0.5 }}
                />
                {fmt(words.sharedShort, { count })}
            </Box>
        </ViewHint>
    );
};
