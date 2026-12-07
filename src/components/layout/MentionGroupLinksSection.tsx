import { useCallback, useEffect, useState } from "react";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { Box, Button, Chip, Option, Select, Stack, Typography } from "@mui/joy";

import { useAuth } from "../../context/authState";
import { useMentionGroupsContext } from "../../context/MentionGroupsContext";
import { useGroupRefusal } from "../../hooks/common/useGroupRefusal";
import { fmt, useTranslation } from "../../i18n";
import { GroupLink, listGroupLinks } from "../../services/mentionGroupLinksApi";
import { isGroupAdmin, MentionGroup } from "../../services/mentionGroupsApi";
import { g } from "../../theme/tokens";
import { SuspendedLinkLine } from "../ui/groupLinks/SuspendedLinkLine";
import { UnlinkGroupDialog } from "../ui/groupLinks/UnlinkGroupDialog";
import { SettingRow } from "../ui/settings/SettingRow";

/**
 * "Who can change members" and "Linked to" for one group (MIP-2940). The caller renders it only
 * for a group that carries the link fields, so a team without the switch never reaches this.
 */
export const MentionGroupLinksSection = ({
    group,
    zIndex,
    nameOf,
}: {
    group: MentionGroup;
    zIndex?: number;
    /** A person's name by user id, for "who can change members now". */
    nameOf?: (userId: string) => string | undefined;
}) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const { accessToken } = useAuth();
    const { updateGroup, refresh } = useMentionGroupsContext();
    const admin = isGroupAdmin(group);
    const [links, setLinks] = useState<GroupLink[]>([]);
    const [unlinking, setUnlinking] = useState<GroupLink | null>(null);
    const [policyError, setPolicyError] = useState(false);
    const refusal = useGroupRefusal();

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
    const placeWord = (type: GroupLink["targetType"]) =>
        type === "project"
            ? s.placeProject
            : type === "channel"
              ? s.placeChat
              : type === "personal_note"
                ? s.placeNote
                : s.placeFolder;
    // The lock, named: the place comes from the server for the viewer only (never a place they
    // cannot see). A group owner also has the links, which say whether it is the privacy of the
    // place or the edit access of the link that locks it.
    const lockPlace = group.lockPlace;
    const linksKnown = admin && links.length > 0 && links.every((l) => !l.hidden);
    const lockedByWrite = linksKnown && !links.some((l) => l.isPrivate);
    const namedLock = lockPlace
        ? fmt(linksKnown ? (lockedByWrite ? s.lockWriteNamed : s.lockPrivateNamed) : s.lockNamed, {
              group: label,
              kind: placeWord(lockPlace.targetType),
              place: lockPlace.name,
          })
        : fmt(s.lockUnnamed, { group: label });
    // Without a code (an older server) the English-era sentence is the fallback; it carries its
    // own "Unlink it to choose again".
    const lockText = !locked
        ? ""
        : !group.lockReasonCode
          ? fmt(s.policyLocked, { group: label })
          : admin
            ? `${namedLock} ${s.lockUnlinkHint}`
            : namedLock;
    const names = (ids: string[]) => ids.map((id) => nameOf?.(id)).filter((n): n is string => !!n);
    const who = group.whoCanChangeMembers;
    const whoLines: string[] = [];
    if (who) {
        if (who.anyoneCanChange) {
            whoLines.push(s.whoAnyone);
        } else {
            const owners = names(who.owners);
            const managers = names(who.managers);
            if (owners.length) whoLines.push(fmt(s.whoOwners, { names: owners.join(", ") }));
            if (managers.length) whoLines.push(fmt(s.whoManagers, { names: managers.join(", ") }));
            if (!owners.length && !managers.length) whoLines.push(s.whoTeamAdmins);
        }
    }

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
                        {locked ? lockText : policy === "managers" ? s.policyOnlyManagers : ""}
                    </Typography>
                </Box>
                <Select
                    aria-label={s.membersPolicyTitle}
                    disabled={locked || !admin}
                    size="sm"
                    slotProps={{ listbox: { sx: { zIndex: zIndex ?? undefined } } }}
                    sx={{ alignSelf: "flex-start", minWidth: 180 }}
                    value={policy}
                    startDecorator={
                        locked ? <LockOutlinedIcon sx={{ fontSize: 14 }} /> : undefined
                    }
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
                {whoLines.length > 0 && (
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {s.whoCanChange}: {whoLines.join(" · ")}
                    </Typography>
                )}
                {whoLines.length > 0 && locked && who?.editorsActAsOwners === false && (
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {s.whoEditorsNot}
                    </Typography>
                )}
                {policyError && !refusal.message && (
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
                            <Box key={link.linkId}>
                                <Box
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
                                            {link.isPrivate && (
                                                <Chip size="sm" variant="outlined">
                                                    {s.privateTag}
                                                </Chip>
                                            )}
                                            <Typography
                                                level="body-sm"
                                                sx={{
                                                    flex: 1,
                                                    minWidth: 0,
                                                    color: g.text.primary,
                                                }}
                                                noWrap
                                            >
                                                {link.placeName}
                                            </Typography>
                                        </>
                                    )}
                                    {link.suspended && (
                                        <Chip color="warning" size="sm" variant="soft">
                                            {s.suspendedTag}
                                        </Chip>
                                    )}
                                    <Button
                                        size="sm"
                                        variant="plain"
                                        onClick={() => setUnlinking(link)}
                                    >
                                        {s.unlink}
                                    </Button>
                                </Box>
                                <Box sx={{ mt: link.suspended ? 0.5 : 0 }}>
                                    <SuspendedLinkLine
                                        accessToken={accessToken ?? ""}
                                        groupLabel={label}
                                        link={link}
                                        onDone={() => void load()}
                                    />
                                </Box>
                            </Box>
                        ))}
                    </Stack>
                </Box>
            )}
            {unlinking && (
                <UnlinkGroupDialog
                    accessToken={accessToken ?? ""}
                    alsoByHand={unlinking.alsoByHandCount}
                    groupName={group.groupName}
                    linkId={unlinking.linkId}
                    placeName={unlinking.hidden ? s.hiddenPlace : (unlinking.placeName ?? "")}
                    zIndex={zIndex}
                    brought={
                        unlinking.broughtCount === undefined
                            ? undefined
                            : unlinking.broughtCount + (unlinking.alsoByHandCount ?? 0)
                    }
                    open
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
