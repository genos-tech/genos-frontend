import { Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import type { PlaceLinkMember } from "../../../services/mentionGroupLinksApi";
import { g } from "../../../theme/tokens";

/** "via @design, @eng · also added by hand" under a member's name. Nothing for a person no group
 *  holds here (and so nothing at all while group links are off). */
export const ViaGroupLine = ({ member }: { member: PlaceLinkMember | undefined }) => {
    const { t } = useTranslation();
    if (!member || member.via.length === 0) return null;
    const groups = member.via.map((v) => `@${v.groupName}`).join(", ");
    return (
        <Typography level="body-xs" sx={{ color: g.text.secondary, mt: "-2px" }}>
            <Typography component="span" level="body-xs" sx={{ color: g.success.text }}>
                {fmt(t.common.groupLinks.via, { groups })}
            </Typography>
            {member.alsoByHand && ` · ${t.common.groupLinks.alsoByHand}`}
        </Typography>
    );
};
