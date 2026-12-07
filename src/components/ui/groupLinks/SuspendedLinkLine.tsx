import { useState } from "react";
import { Box, Button, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { GroupLink, reconfirmGroupLink } from "../../../services/mentionGroupLinksApi";
import { g } from "../../../theme/tokens";

type Props = {
    accessToken: string;
    link: GroupLink;
    /** "@design": the group the link belongs to. */
    groupLabel: string;
    /** After the link is re-confirmed: the caller re-reads its list, so the row loses the flag. */
    onDone: () => void;
};

/**
 * What a suspended link says and what can be done about it (MIP-2975): why the group adds nobody
 * new through it, and "Re-confirm" for a manager of the place. Renders nothing for a link that
 * is not suspended, which includes every viewer the server sends no flag to.
 */
export const SuspendedLinkLine = ({ accessToken, link, groupLabel, onDone }: Props) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    if (!link.suspended) return null;
    const why =
        link.suspendedReason === "creator_left_team"
            ? s.suspendedLeft
            : link.suspendedReason === "creator_lost_rights"
              ? s.suspendedLost
              : "";
    return (
        <Box
            role="note"
            sx={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 1,
                px: 1.25,
                py: 0.75,
                borderRadius: g.radius.md,
                backgroundColor: g.warning.subtle,
                color: g.warning.text,
            }}
        >
            <Typography level="body-xs" sx={{ flex: 1, minWidth: 160, color: "inherit" }}>
                {[why, fmt(s.suspendedNote, { group: groupLabel })].filter(Boolean).join(" ")}
                {failed && (
                    <Box component="span" role="alert" sx={{ display: "block", mt: 0.5 }}>
                        {s.reconfirmFailed}
                    </Box>
                )}
            </Typography>
            <Button
                color="warning"
                loading={busy}
                size="sm"
                variant="outlined"
                onClick={async () => {
                    setBusy(true);
                    setFailed(false);
                    const res = await reconfirmGroupLink(accessToken, { link_id: link.linkId });
                    setBusy(false);
                    if (!res.ok) {
                        setFailed(true);
                        return;
                    }
                    onDone();
                }}
            >
                {s.reconfirm}
            </Button>
        </Box>
    );
};
