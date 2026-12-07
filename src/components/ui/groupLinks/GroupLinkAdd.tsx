import { useEffect, useMemo, useState } from "react";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import { Alert, Box, Button, Option, Select, Typography } from "@mui/joy";

import { useAuth } from "../../../context/authState";
import { useMentionGroupsContext } from "../../../context/MentionGroupsContext";
import { fmt, useTranslation } from "../../../i18n";
import {
    createGroupLink,
    previewGroupLink,
    type LinkPreview,
    type LinkTargetType,
} from "../../../services/mentionGroupLinksApi";
import { groupLinksOn } from "../../../services/mentionGroupsApi";
import { g } from "../../../theme/tokens";
import { GroupLinkChoice, type GroupLinkMode } from "./GroupLinkChoice";

type Props = {
    targetType: Extract<LinkTargetType, "personal_note" | "team_folder">;
    targetId: string;
    place: "note" | "folder";
    /** Whether the person may keep a group in sync here (the note's owner, a folder's manager). */
    canLink: boolean;
    /** A private place locks the group's member list while it is linked. */
    privatePlace: boolean;
    /** Add the group's people one time, with the role chosen. True when it worked. */
    onAddOnce: (userIds: string[], role: "viewer" | "editor") => Promise<boolean>;
    /** A link was made: re-read the member list. */
    onLinked: () => void;
    /** Groups already linked or the like to leave out of the list. */
    excludeGroupIds?: number[];
    popupZIndex?: number;
};

/**
 * "Add a mention group" for a note's sharing dialog and a team folder: pick a group, then the same
 * choice the invite dialogs of projects and chats give (keep in sync, or add the people once).
 * It renders nothing for a team that has group links off (the groups carry no link fields).
 */
export const GroupLinkAdd = ({
    targetType,
    targetId,
    place,
    canLink,
    privatePlace,
    onAddOnce,
    onLinked,
    excludeGroupIds,
    popupZIndex,
}: Props) => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    const { accessToken } = useAuth();
    const { mentionGroups } = useMentionGroupsContext();
    const [groupId, setGroupId] = useState<number | null>(null);
    const [mode, setMode] = useState<GroupLinkMode>("sync");
    const [role, setRole] = useState<"viewer" | "editor">("viewer");
    const [preview, setPreview] = useState<LinkPreview | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const groups = useMemo(
        () =>
            mentionGroups.filter(
                (grp) => groupLinksOn(grp) && !(excludeGroupIds ?? []).includes(grp.groupId)
            ),
        [mentionGroups, excludeGroupIds]
    );
    const group = groups.find((grp) => grp.groupId === groupId) ?? null;

    useEffect(() => {
        setPreview(null);
        setError(null);
        if (!group || !accessToken) return;
        let live = true;
        void previewGroupLink(accessToken, {
            group_id: group.groupId,
            target_type: targetType,
            target_id: targetId,
        }).then((res) => live && setPreview(res));
        return () => {
            live = false;
        };
    }, [group, accessToken, targetType, targetId]);

    if (groups.length === 0 && !group) return null;

    const label = group ? `@${group.groupName}` : "";
    const count = preview ? Math.max(preview.eligible - preview.alreadyIn, 0) : 0;
    const syncing = canLink && mode === "sync";

    const submit = async () => {
        if (!group || !accessToken) return;
        setBusy(true);
        setError(null);
        try {
            if (syncing) {
                const res = await createGroupLink(accessToken, {
                    group_id: group.groupId,
                    target_type: targetType,
                    target_id: targetId,
                    // Notes and folders speak role ids: 2 editor, 3 viewer.
                    role: role === "editor" ? "2" : "3",
                });
                if (!res.ok) {
                    setError(res.error || fmt(s.linkFailed, { group: label }));
                    return;
                }
                onLinked();
            } else {
                const ids = (group.memberUserIds ?? []).slice();
                if (!(await onAddOnce(ids, role))) {
                    setError(t.chat.modals.addMembers.errorAdd);
                    return;
                }
            }
            setGroupId(null);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mt: 1.5 }}>
            <Typography
                level="body-xs"
                sx={{
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: g.text.secondary,
                }}
            >
                {s.addGroupHeading}
            </Typography>
            <Select
                aria-label={s.addGroupHeading}
                placeholder={s.addGroupPlaceholder}
                size="sm"
                slotProps={{ listbox: { sx: { zIndex: popupZIndex ?? undefined } } }}
                startDecorator={<GroupRoundedIcon sx={{ fontSize: 16 }} />}
                value={groupId}
                onChange={(_, v) => setGroupId(v as number | null)}
            >
                {groups.map((grp) => (
                    <Option key={grp.groupId} value={grp.groupId}>
                        {`@${grp.groupName}`}
                    </Option>
                ))}
            </Select>
            {group && preview && (
                <>
                    <GroupLinkChoice
                        alreadyIn={preview.alreadyIn}
                        canLink={canLink}
                        count={count}
                        groupLabel={label}
                        mode={mode}
                        place={place}
                        popupZIndex={popupZIndex}
                        privatePlace={privatePlace}
                        role={role}
                        roles={["viewer", "editor"]}
                        onModeChange={setMode}
                        onRoleChange={setRole}
                    />
                    {error && (
                        <Alert color="danger" size="sm" variant="soft">
                            {error}
                        </Alert>
                    )}
                    <Button
                        disabled={!syncing && count === 0}
                        loading={busy}
                        size="sm"
                        sx={{ alignSelf: "flex-end" }}
                        onClick={submit}
                    >
                        {syncing
                            ? fmt(s.linkButton, { group: label })
                            : fmt(s.addNowButton, { count })}
                    </Button>
                </>
            )}
        </Box>
    );
};
