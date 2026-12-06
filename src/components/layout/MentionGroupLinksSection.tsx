import { useCallback, useEffect, useState } from "react";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { Box, Button, Chip, Option, Select, Stack, Typography } from "@mui/joy";

import { useAuth } from "../../context/authState";
import { useMentionGroupsContext } from "../../context/MentionGroupsContext";
import { fmt, useTranslation } from "../../i18n";
import { GroupLink, listGroupLinks } from "../../services/mentionGroupLinksApi";
import { MentionGroup } from "../../services/mentionGroupsApi";
import { g } from "../../theme/tokens";
import { UnlinkGroupDialog } from "../ui/groupLinks/UnlinkGroupDialog";
import { SettingRow } from "../ui/settings/SettingRow";

/** May this person change the group's own settings (roles, who can change members, links)? */
export const isGroupAdmin = (group: MentionGroup): boolean =>
    group.myRole === "owner" || group.myRole === "admin";

/**
 * "Who can change members" and "Linked to" for one group (MIP-2940). The caller renders it only
 * for a group that carries the link fields, so a team without the switch never reaches this.
 */
export const MentionGroupLinksSection = ({
    group,
    zIndex,
}: {
    group: MentionGroup;
    zIndex?: number;
}) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const { accessToken } = useAuth();
    const { updateGroup, refresh } = useMentionGroupsContext();
    const admin = isGroupAdmin(group);
    const [links, setLinks] = useState<GroupLink[]>([]);
    const [unlinking, setUnlinking] = useState<GroupLink | null>(null);
    const [policyError, setPolicyError] = useState(false);

    const load = useCallback(async () => {
        if (!accessToken || !admin) {
            setLinks([]);
            return;
        }
        setLinks((await listGroupLinks(accessToken, group.groupId)) ?? []);
    }, [accessToken, admin, group.groupId]);
    useEffect(() => {
        void load();
    }, [load, group.linkCount]);

    const kind = (type: GroupLink["targetType"]) =>
        type === "project"
            ? s.kindProject
            : type === "channel"
              ? s.kindChat
              : type === "personal_note"
                ? s.kindNote
                : s.kindFolder;

    const locked = group.locked === true;
    const policy = group.effectivePolicy ?? group.membersPolicy ?? "anyone";
    const label = `@${group.groupName}`;

    return (
        <Stack spacing={1.5}>
            <SettingRow
                guideId="mentionGroups.membersPolicy"
                sx={{ gap: 1, alignItems: "stretch" }}
            >
                <Box>
                    <Typography level="title-sm" sx={{ color: g.text.primary }}>
                        {s.membersPolicyTitle}
                    </Typography>
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {locked
                            ? fmt(s.policyLocked, { group: label })
                            : policy === "managers"
                              ? s.policyOnlyManagers
                              : ""}
                    </Typography>
                </Box>
                <Select
                    aria-label={s.membersPolicyTitle}
                    disabled={locked || !admin}
                    size="sm"
                    startDecorator={
                        locked ? <LockOutlinedIcon sx={{ fontSize: 14 }} /> : undefined
                    }
                    sx={{ alignSelf: "flex-start", minWidth: 180 }}
                    value={policy}
                    slotProps={{ listbox: { sx: { zIndex: zIndex ?? undefined } } }}
                    onChange={async (_, next) => {
                        if (!next || next === policy) return;
                        setPolicyError(false);
                        // The server's own refusal (locked, not an owner) leaves it as it was.
                        const res = await updateGroup(group.groupId, { membersPolicy: next });
                        if (!res) setPolicyError(true);
                    }}
                >
                    <Option value="anyone">{s.policyAnyone}</Option>
                    <Option value="managers">{s.policyManagers}</Option>
                </Select>
                {policyError && (
                    <Typography level="body-xs" role="alert" sx={{ color: g.danger.text }}>
                        {s.policyFailed}
                    </Typography>
                )}
            </SettingRow>

            {admin && links.length > 0 && (
                <Box>
                    <Typography level="title-sm" sx={{ mb: 0.75, color: g.text.primary }}>
                        {s.linkedToHeading}
                    </Typography>
                    <Stack spacing={0.75}>
                        {links.map((link) => (
                            <Box
                                key={link.linkId}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 1,
                                    px: 1.25,
                                    py: 0.75,
                                    borderRadius: g.radius.md,
                                    border: `1px solid ${g.border.subtle}`,
                                }}
                            >
                                {link.hidden ? (
                                    <Typography
                                        level="body-sm"
                                        sx={{ flex: 1, minWidth: 0, color: g.text.secondary }}
                                    >
                                        {s.hiddenPlace}
                                    </Typography>
                                ) : (
                                    <>
                                        <Chip size="sm" variant="soft">
                                            {kind(link.targetType)}
                                        </Chip>
                                        <Typography
                                            level="body-sm"
                                            noWrap
                                            sx={{ flex: 1, minWidth: 0, color: g.text.primary }}
                                        >
                                            {link.placeName}
                                        </Typography>
                                    </>
                                )}
                                <Button
                                    size="sm"
                                    variant="plain"
                                    onClick={() => setUnlinking(link)}
                                >
                                    {s.unlink}
                                </Button>
                            </Box>
                        ))}
                    </Stack>
                </Box>
            )}
            {unlinking && (
                <UnlinkGroupDialog
                    open
                    accessToken={accessToken ?? ""}
                    groupName={group.groupName}
                    linkId={unlinking.linkId}
                    placeName={unlinking.hidden ? s.hiddenPlace : (unlinking.placeName ?? "")}
                    zIndex={zIndex}
                    onClose={() => setUnlinking(null)}
                    onDone={() => {
                        void load();
                        void refresh();
                    }}
                />
            )}
        </Stack>
    );
};
