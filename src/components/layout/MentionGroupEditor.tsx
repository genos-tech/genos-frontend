import { useMemo, useState } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import {
    Box,
    Chip,
    Divider,
    IconButton,
    Input,
    List,
    ListItem,
    ListItemButton,
    Option,
    Radio,
    RadioGroup,
    Select,
    Stack,
    Typography,
} from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { useAuth } from "../../context/authState";
import { useMentionGroupsContext } from "../../context/MentionGroupsContext";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useBusyKeys } from "../../hooks/common/useBusyKeys";
import { useGroupRefusal } from "../../hooks/common/useGroupRefusal";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../i18n";
import { setMentionGroupRole } from "../../services/mentionGroupLinksApi";
import { groupLinksOn, isGroupAdmin, MentionGroup } from "../../services/mentionGroupsApi";
import { trackPending } from "../../services/pending/pendingStore";
import { UserProps } from "../../types/admin";
import { AppTooltip } from "../ui/AppTooltip";
import { AvatarWithStatus } from "../ui/avatars/avatarWithStatus";
import { EmptyState } from "../ui/feedback/EmptyState";
import { Spinner } from "../ui/feedback/Skeleton";
import { InlineTitleEdit } from "../ui/fields/InlineTitleEdit";
import { SearchField } from "../ui/fields/SearchField";
import { RadioCardText } from "../ui/groupLinks/RadioCardText";
import { ConfirmDialog } from "../ui/modal/ConfirmDialog";
import { plainButtonSx } from "../ui/plainButtonStyles";
import { MentionGroupLinksSection } from "./MentionGroupLinksSection";

type Props = {
    groupId: number;
    useTEM: TeamManagementState | undefined;
    // Required by `AvatarWithStatus`'s backwards-compat prop surface.
    // Threaded through from the call site (SettingsModal / App root).
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    // Called after the group is successfully deleted so the host
    // (panel / modal) can clear its selection / close itself.
    onDeleted?: () => void;
};

// Single-group editor: name + description + members. Extracted from
// `MentionGroupsPanel` so the same UI can be embedded inside the
// settings panel (next to the group list) AND inside the focused
// `MentionGroupModal` opened by clicking an @group chip.
export const MentionGroupEditor = ({
    groupId,
    useTEM,
    myself,
    setMyself,
    socket,
    useCM,
    useUISM,
    onDeleted,
}: Props) => {
    const { mode } = useColorScheme();
    const { t } = useTranslation();
    const isDark = mode === "dark";

    const { mentionGroups, updateGroup, deleteGroup, addMembers, removeMember, refresh } =
        useMentionGroupsContext();
    const { accessToken } = useAuth();
    const [roleError, setRoleError] = useState(false);
    const refusal = useGroupRefusal();
    // Adding and removing a person: a spinner on their row, and one call at a time.
    const memberCalls = useBusyKeys();
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleteKeep, setDeleteKeep] = useState<"keep" | "remove">("keep");

    const [editingDescription, setEditingDescription] = useState<string | null>(null);
    const [memberPickerQuery, setMemberPickerQuery] = useState("");

    const group: MentionGroup | undefined = useMemo(
        () => mentionGroups.find((g) => g.groupId === groupId),
        [mentionGroups, groupId]
    );

    const teamMembers: UserProps[] = useMemo(
        () => useTEM?.teamMembers ?? [],
        [useTEM?.teamMembers]
    );
    const teamMemberProfiles = useMemo(
        () => useTEM?.teamMemberProfiles ?? {},
        [useTEM?.teamMemberProfiles]
    );

    const candidateMembers = useMemo(() => {
        if (!group) return [];
        const existing = new Set(group.memberUserIds);
        const q = memberPickerQuery.trim().toLowerCase();
        return teamMembers.filter((u) => {
            if (existing.has(u.userId)) return false;
            if (!q) return true;
            return (
                (u.userName || "").toLowerCase().includes(q) ||
                (u.userEmail || "").toLowerCase().includes(q)
            );
        });
    }, [group, teamMembers, memberPickerQuery]);

    const memberRows = useMemo(() => {
        if (!group) return [];
        return group.memberUserIds.map((uid) => ({
            userId: uid,
            user: teamMemberProfiles[uid] ?? teamMembers.find((u) => u.userId === uid),
        }));
    }, [group, teamMembers, teamMemberProfiles]);

    if (!group) {
        return (
            <Typography level="body-md" sx={{ opacity: 0.7 }}>
                {t.settings.mentionGroups.notFound}
            </Typography>
        );
    }

    // Roles, the lock and the links exist only for a team the server turned group links on for.
    // Without the fields everything below is the editor as it always was.
    const linksOn = groupLinksOn(group);
    const admin = linksOn && isGroupAdmin(group);
    const manager = linksOn && group.myRole === "manager";
    const managersOnly = linksOn && group.effectivePolicy === "managers";
    // Add / remove members and rename: open to everyone unless the group is owners-and-managers.
    const canChangeMembers = !managersOnly || admin || manager;
    const canEditGroup = !managersOnly || admin;
    const roleOf = (userId: string): "owner" | "manager" | null =>
        group.roles?.find((r) => r.userId === userId)?.role ?? null;
    const sRoles = t.common.groupLinks;

    const handleRole = async (userId: string, next: "owner" | "manager" | null) => {
        setRoleError(false);
        const res = await setMentionGroupRole(accessToken ?? "", {
            group_id: group.groupId,
            user_id: userId,
            role: next,
        });
        if (!res.ok && !res.code) setRoleError(true);
        await refresh();
    };

    const handleDescriptionSave = async () => {
        if (editingDescription == null) return;
        if (editingDescription === group.description) {
            setEditingDescription(null);
            return;
        }
        await trackPending(updateGroup(group.groupId, { description: editingDescription }));
        setEditingDescription(null);
    };

    // Delete is an Undo toast, not a question (MIP-1300): the group leaves at once
    // and the DELETE is sent when the window ends.
    // A group linked to places asks first what happens to the people it brought in (MIP-2940).
    const runDelete = (keepPeople: boolean) => {
        deleteGroup(
            group.groupId,
            {
                message: fmt(t.settings.mentionGroups.deleted, { name: group.groupName }),
                errorMessage: fmt(t.settings.mentionGroups.deleteFailed, {
                    name: group.groupName,
                }),
            },
            keepPeople
        );
        onDeleted?.();
    };
    const handleDelete = () => {
        if (linksOn && (group.linkCount ?? 0) > 0 && admin) {
            setDeleteKeep("keep");
            setConfirmDelete(true);
            return;
        }
        runDelete(true);
    };

    return (
        <Stack spacing={1.5}>
            {/* Name + delete */}
            <Stack alignItems="center" direction="row" spacing={1}>
                {canEditGroup ? (
                    <InlineTitleEdit
                        ariaLabel={t.settings.mentionGroups.namePlaceholder}
                        level="title-lg"
                        renderValue={(name) => <>@{name}</>}
                        sx={{ flex: 1 }}
                        value={group.groupName}
                        onCommit={(next) =>
                            void trackPending(updateGroup(group.groupId, { groupName: next }))
                        }
                    />
                ) : (
                    <Typography level="title-lg" sx={{ flex: 1 }}>
                        @{group.groupName}
                    </Typography>
                )}
                {linksOn && group.myRole && (
                    <Chip size="sm" variant="soft">
                        {fmt(sRoles.youAre, {
                            role:
                                group.myRole === "owner"
                                    ? sRoles.roleOwner
                                    : group.myRole === "manager"
                                      ? sRoles.roleManager
                                      : sRoles.roleAdmin,
                        })}
                    </Chip>
                )}
                {canEditGroup && (
                    <AppTooltip size="sm" title={t.settings.mentionGroups.deleteGroup}>
                        <IconButton
                            color="danger"
                            size="sm"
                            variant="plain"
                            onClick={handleDelete}
                        >
                            <DeleteOutlineRoundedIcon />
                        </IconButton>
                    </AppTooltip>
                )}
            </Stack>

            {refusal.message && (
                <Typography level="body-xs" role="alert" sx={{ color: "danger.600" }}>
                    {refusal.message}
                </Typography>
            )}

            {/* Description */}
            {editingDescription != null ? (
                <Input
                    placeholder={t.settings.mentionGroups.descriptionPlaceholder}
                    size="md"
                    value={editingDescription}
                    autoFocus
                    onBlur={() => void handleDescriptionSave()}
                    onChange={(e) => setEditingDescription(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") void handleDescriptionSave();
                        if (e.key === "Escape") setEditingDescription(null);
                    }}
                />
            ) : (
                <Typography
                    component="button"
                    level="body-md"
                    sx={[
                        plainButtonSx,
                        {
                            opacity: 0.75,
                            cursor: "text",
                            display: "block",
                            textAlign: "start",
                            fontStyle: group.description ? "normal" : "italic",
                        },
                    ]}
                    onClick={() => canEditGroup && setEditingDescription(group.description || "")}
                >
                    {group.description || t.settings.mentionGroups.addDescription}
                </Typography>
            )}

            <Divider />

            {linksOn && (
                <>
                    <MentionGroupLinksSection
                        group={group}
                        zIndex={undefined}
                        nameOf={(id) =>
                            (teamMemberProfiles[id] ?? teamMembers.find((u) => u.userId === id))
                                ?.userName
                        }
                    />
                    {admin && !group.roles?.some((r) => r.role === "owner") && (
                        <Typography level="body-xs" sx={{ color: "text.secondary" }}>
                            {sRoles.noOwner}
                        </Typography>
                    )}
                    <Divider />
                </>
            )}

            {/* Members */}
            <Stack alignItems="center" direction="row" spacing={1}>
                <PersonRoundedIcon sx={{ fontSize: 18, opacity: 0.7 }} />
                <Typography level="title-md">
                    {fmt(t.settings.mentionGroups.membersCount, {
                        count: group.memberCount,
                    })}
                </Typography>
            </Stack>
            {memberRows.length === 0 ? (
                <EmptyState
                    body={t.settings.mentionGroups.noMembers}
                    data-empty="mention-group-members"
                    size="xs"
                />
            ) : (
                <List sx={{ "--ListItem-paddingY": "6px" }}>
                    {memberRows.map((row) => (
                        <ListItem key={row.userId} sx={{ display: "flex", alignItems: "center" }}>
                            <Box sx={{ mr: 1.25, display: "inline-flex" }}>
                                <AvatarWithStatus
                                    avatarSize={32}
                                    avatarUser={row.user}
                                    isYou={row.userId === myself.userId}
                                    myself={myself}
                                    setMyself={setMyself}
                                    showPulseDot={true}
                                    socket={socket}
                                    useCM={useCM}
                                    useUISM={useUISM}
                                />
                            </Box>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <Typography level="body-md" sx={{ fontWeight: 500 }} noWrap>
                                    {row.user?.userName || row.userId}
                                </Typography>
                            </Box>
                            {linksOn &&
                                (admin ? (
                                    <Select
                                        aria-label={sRoles.roleLabel}
                                        size="sm"
                                        sx={{ mr: 0.5, minWidth: 110 }}
                                        value={roleOf(row.userId) ?? "member"}
                                        onChange={(_, next) =>
                                            next &&
                                            void handleRole(
                                                row.userId,
                                                next === "member"
                                                    ? null
                                                    : (next as "owner" | "manager")
                                            )
                                        }
                                    >
                                        <Option value="member">{sRoles.roleMember}</Option>
                                        <Option value="manager">{sRoles.roleManager}</Option>
                                        <Option value="owner">{sRoles.roleOwner}</Option>
                                    </Select>
                                ) : (
                                    roleOf(row.userId) && (
                                        <Chip
                                            size="sm"
                                            sx={{ mr: 0.5 }}
                                            variant="soft"
                                            color={
                                                roleOf(row.userId) === "owner"
                                                    ? "primary"
                                                    : "success"
                                            }
                                        >
                                            {roleOf(row.userId) === "owner"
                                                ? sRoles.roleOwner
                                                : sRoles.roleManager}
                                        </Chip>
                                    )
                                ))}
                            {(canChangeMembers || row.userId === myself.userId) && (
                                <AppTooltip
                                    size="sm"
                                    title={t.settings.mentionGroups.removeMember}
                                >
                                    <IconButton
                                        color="neutral"
                                        loading={memberCalls.isBusy(row.userId)}
                                        size="sm"
                                        variant="plain"
                                        onClick={() =>
                                            void memberCalls.run(row.userId, () =>
                                                removeMember(group.groupId, row.userId)
                                            )
                                        }
                                    >
                                        <CloseRoundedIcon />
                                    </IconButton>
                                </AppTooltip>
                            )}
                        </ListItem>
                    ))}
                </List>
            )}

            {roleError && (
                <Typography level="body-xs" role="alert" sx={{ color: "danger.600" }}>
                    {sRoles.roleChangeFailed}
                </Typography>
            )}

            <Divider />

            {canChangeMembers ? (
                <>
                    {/* Add member picker */}
                    <Stack alignItems="center" direction="row" spacing={1}>
                        <PersonAddAltRoundedIcon sx={{ fontSize: 18, opacity: 0.7 }} />
                        <Typography level="title-md">
                            {t.settings.mentionGroups.addMembers}
                        </Typography>
                    </Stack>
                    <SearchField
                        placeholder={t.settings.mentionGroups.searchMembersPlaceholder}
                        value={memberPickerQuery}
                        onChange={setMemberPickerQuery}
                    />
                    <List
                        sx={{
                            "--ListItem-paddingY": "6px",
                            maxHeight: 240,
                            overflowY: "auto",
                            border: "1px solid",
                            borderColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)",
                            borderRadius: "md",
                        }}
                    >
                        {candidateMembers.length === 0 && (
                            <ListItem>
                                <Typography level="body-sm" sx={{ opacity: 0.7 }}>
                                    {memberPickerQuery
                                        ? t.settings.mentionGroups.noMatchingMembers
                                        : t.settings.mentionGroups.everyoneAlreadyMember}
                                </Typography>
                            </ListItem>
                        )}
                        {candidateMembers.map((u) => (
                            <ListItem key={u.userId} sx={{ p: 0 }}>
                                <ListItemButton
                                    disabled={memberCalls.isBusy(u.userId)}
                                    sx={{ px: 1.5, py: 0.75 }}
                                    onClick={() =>
                                        void memberCalls.run(u.userId, () =>
                                            addMembers(group.groupId, [u.userId])
                                        )
                                    }
                                >
                                    <Box sx={{ mr: 1.25, display: "inline-flex" }}>
                                        <AvatarWithStatus
                                            avatarSize={32}
                                            avatarUser={u}
                                            isYou={u.userId === myself.userId}
                                            myself={myself}
                                            setMyself={setMyself}
                                            showPulseDot={true}
                                            socket={socket}
                                            useCM={useCM}
                                            useUISM={useUISM}
                                        />
                                    </Box>
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        <Typography
                                            level="body-md"
                                            sx={{ fontWeight: 500 }}
                                            noWrap
                                        >
                                            {u.userName}
                                        </Typography>
                                    </Box>
                                    <CheckRoundedIcon
                                        sx={{ fontSize: 18, color: "primary.500" }}
                                    />
                                    {memberCalls.isBusy(u.userId) && (
                                        <Box sx={{ ml: "auto", display: "inline-flex" }}>
                                            <Spinner />
                                        </Box>
                                    )}
                                </ListItemButton>
                            </ListItem>
                        ))}
                    </List>
                </>
            ) : (
                <Typography level="body-xs" sx={{ color: "text.secondary" }}>
                    {sRoles.policyOnlyManagers}
                </Typography>
            )}
            {confirmDelete && (
                <ConfirmDialog
                    cancelLabel={t.common.actions.cancel}
                    confirmLabel={t.common.actions.delete}
                    title={fmt(sRoles.deleteTitle, { group: `@${group.groupName}` })}
                    description={fmt(sRoles.deleteDescription, {
                        group: `@${group.groupName}`,
                        count: group.linkCount ?? 0,
                    })}
                    destructive
                    open
                    onClose={() => setConfirmDelete(false)}
                    onConfirm={() => {
                        setConfirmDelete(false);
                        runDelete(deleteKeep === "keep");
                    }}
                >
                    <RadioGroup
                        aria-label={sRoles.unlinkChoiceLabel}
                        sx={{ gap: 1, mt: 1 }}
                        value={deleteKeep}
                        onChange={(e) => setDeleteKeep(e.target.value as "keep" | "remove")}
                    >
                        <Radio
                            value="keep"
                            label={
                                <RadioCardText
                                    title={sRoles.keepEveryone}
                                    body={fmt(sRoles.deleteKeepBody, {
                                        group: `@${group.groupName}`,
                                    })}
                                />
                            }
                        />
                        <Radio
                            value="remove"
                            label={
                                <RadioCardText
                                    body={sRoles.deleteRemoveBody}
                                    title={sRoles.deleteRemove}
                                />
                            }
                        />
                    </RadioGroup>
                </ConfirmDialog>
            )}
        </Stack>
    );
};
