import { useState } from "react";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import { Box, Button, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import type { GroupLink, PlaceLinkMember } from "../../../services/mentionGroupLinksApi";
import { g } from "../../../theme/tokens";
import { UnlinkGroupDialog } from "./UnlinkGroupDialog";

type Props = {
    accessToken: string;
    links: GroupLink[];
    byUser: Record<string, PlaceLinkMember>;
    placeName: string;
    /** May this person unlink (a place manager). Others see the strip without the button. */
    canUnlink: boolean;
    zIndex: number;
    /** After an unlink: the caller re-reads the links and its member list. */
    onChanged: () => void;
};

/** "Synced with @design · 12 people · Unlink" above a member list. One row per linked group.
 *  Renders nothing for a place no group is linked to, which includes every team with links off. */
export const SyncedGroupsStrip = ({
    accessToken,
    links,
    byUser,
    placeName,
    canUnlink,
    zIndex,
    onChanged,
}: Props) => {
    const { t } = useTranslation();
    const [unlinking, setUnlinking] = useState<GroupLink | null>(null);
    if (links.length === 0) return null;
    const heldBy = (groupId: number) =>
        Object.values(byUser).filter((m) => m.via.some((v) => v.groupId === groupId));
    const held = unlinking ? heldBy(unlinking.groupId) : [];
    return (
        <>
            {links.map((link) => (
                <Box
                    key={link.linkId}
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 1,
                        px: 1.5,
                        py: 0.75,
                        borderRadius: g.radius.md,
                        backgroundColor: g.success.subtle,
                    }}
                >
                    <SyncRoundedIcon sx={{ fontSize: 16, color: g.success.text }} />
                    <Typography
                        level="body-sm"
                        sx={{ flex: 1, minWidth: 0, color: g.text.primary }}
                    >
                        {fmt(t.common.groupLinks.syncedWith, {
                            group: `@${link.groupName ?? ""}`,
                            count: heldBy(link.groupId).length,
                        })}
                    </Typography>
                    {canUnlink && (
                        <Button size="sm" variant="plain" onClick={() => setUnlinking(link)}>
                            {t.common.groupLinks.unlink}
                        </Button>
                    )}
                </Box>
            ))}
            {unlinking && (
                <UnlinkGroupDialog
                    open
                    accessToken={accessToken}
                    alsoByHand={held.filter((m) => m.alsoByHand).length}
                    brought={held.length}
                    groupName={unlinking.groupName ?? ""}
                    linkId={unlinking.linkId}
                    placeName={placeName}
                    zIndex={zIndex}
                    onClose={() => setUnlinking(null)}
                    onDone={onChanged}
                />
            )}
        </>
    );
};
