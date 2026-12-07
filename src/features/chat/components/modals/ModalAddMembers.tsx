import React, { useEffect, useMemo, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import { Alert, Box, Button, Checkbox, Chip, Typography } from "@mui/joy";
import { Socket } from "socket.io-client";

import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { Clickable } from "../../../../components/ui/Clickable";
import { SearchField } from "../../../../components/ui/fields/SearchField";
import {
    GroupLinkChoice,
    GroupLinkMode,
} from "../../../../components/ui/groupLinks/GroupLinkChoice";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useAuth } from "../../../../context/authState";
import { useMentionGroupsContext } from "../../../../context/MentionGroupsContext";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../../../i18n";
import {
    createGroupLink,
    LinkPreview,
    LinkTargetType,
    previewGroupLink,
} from "../../../../services/mentionGroupLinksApi";
import { groupLinksOn, MentionGroup } from "../../../../services/mentionGroupsApi";
import { g } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { AllChatProps } from "../../../../types/chat";
import { ownTeamOnly, withoutDeletedUsers } from "../../../../utils/teamRoster";
import { popTeamMembers } from "../../../admin/services/popTeamMembers";
import { addMembersToChat } from "../../services/addMembersToChat";
import { MDM_MAX_MEMBERS } from "../../utils/mdmLimit";

type Props = {
    socket: Socket | null;
    myself: UserProps;
    chat: AllChatProps;
    open: boolean;
    setOpen: (value: boolean) => void;
    useCM: ChatManagementState;
    useTEM: Pick<TeamManagementState, "teamMembers" | "teamMemberProfiles">;
    useUISM: UIStateManagementState;
    setMyself: (value: UserProps) => void;
    /** Extra user ids to hide from the picker, on top of the ones this
     *  modal derives itself. Needed for GM / project, whose rosters this
     *  component can't see — `AllChatProps` only carries `dmPartnerUser`
     *  (DM) and `mdmMembers` (MDM). Callers pass the roster they already
     *  loaded for their member list. */
    excludeUserIds?: string[];
    /** Overrides the default `addMembersToChat` dispatch. Return true on
     *  success (the modal closes). Lets the profile modals own their own
     *  add+notify while reusing this picker — `addMembersToChat` speaks
     *  DM→MDM conversion and MDM adds, which is not what they need. A string is a failure
     *  with its own words, shown instead of the generic line. */
    onAdd?: (memberIds: string[]) => Promise<boolean | string>;
    /** Title override — "Add members to <this project>" reads better than
     *  the DM-flavoured default when hosted in a profile modal. */
    heading?: string;
    /** Stacking layer. Defaults to the page-level 10000 this modal has
     *  always used (chat list / pane header open it over the page). A
     *  modal-hosted opener MUST pass its own z + 1: the profile modals sit
     *  at PROFILE_MODAL_Z_INDEX, so the default would render this picker
     *  behind the very modal that opened it. */
    zIndex?: number;
    /** Where the people are being added, when it is a place a group can be linked to (a project
     *  or a group chat). Together with a team that has group links on, it makes the picker offer
     *  mention groups (MIP-2940). Left out, or with the switch off, the picker is exactly what it
     *  always was. */
    groupTarget?: {
        teamId: string;
        targetType: Extract<LinkTargetType, "project" | "channel">;
        targetId: string;
        isPrivate: boolean;
        /** May this person keep a group in sync here (a place manager). */
        canLink: boolean;
        /** Roles a synced person can get; a project has viewer/editor, a chat none to choose. */
        roles?: ("viewer" | "editor")[];
    };
    /** Called after at least one group was linked, so the host can re-read its member list. */
    onLinked?: () => void;
};

export const ModalAddMembers: React.FC<Props> = ({
    socket,
    myself,
    chat,
    open,
    setOpen,
    useCM,
    useTEM,
    useUISM,
    setMyself,
    excludeUserIds,
    onAdd,
    heading,
    zIndex = 10000,
    groupTarget,
    onLinked,
}) => {
    const { t } = useTranslation();
    const { accessToken } = useAuth();
    const { mentionGroups } = useMentionGroupsContext();
    // Only groups that carry the new fields: a team without the switch never sees a group row.
    const linkableGroups = useMemo(
        () => (groupTarget ? mentionGroups.filter(groupLinksOn) : []),
        [groupTarget, mentionGroups]
    );
    const [selectedGroups, setSelectedGroups] = useState<MentionGroup[]>([]);
    const [groupMode, setGroupMode] = useState<GroupLinkMode>("sync");
    const [groupRole, setGroupRole] = useState<"viewer" | "editor">("viewer");
    const [previews, setPreviews] = useState<Record<number, LinkPreview | null>>({});
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedMembers, setSelectedMembers] = useState<UserProps[]>([]);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [teamMembers, setTeamMembers] = useState<UserProps[]>([]);
    const [existingMemberIds, setExistingMemberIds] = useState<Set<string>>(new Set());
    const [isLoading, setIsLoading] = useState(false);

    // Load team members when modal opens
    useEffect(() => {
        if (open && myself.userId) {
            // Use team members from useTEM if available, otherwise load them
            // `ownTeamOnly`: the roster also carries the other teams'
            // people you already work with, and the server will not let you
            // add them here — access across teams comes from the share.
            if (useTEM.teamMembers.length > 0) {
                setTeamMembers(
                    ownTeamOnly(useTEM.teamMembers).filter((m) => m.userId !== myself.userId)
                );
            } else {
                popTeamMembers(myself).then((members) => {
                    setTeamMembers(ownTeamOnly(members).filter((m) => m.userId !== myself.userId));
                });
            }

            // Determine existing members based on chat type
            const existingIds = new Set<string>();
            existingIds.add(myself.userId); // Always exclude myself

            if (chat.chatType === 1 && chat.dmPartnerUser) {
                existingIds.add(chat.dmPartnerUser.userId);
            } else if (chat.chatType === 4 && chat.mdmMembers) {
                chat.mdmMembers.forEach((m) => existingIds.add(m.userId));
            }
            // GM / project rosters aren't on `AllChatProps`, so their
            // callers hand us the list they already loaded.
            excludeUserIds?.forEach((id) => existingIds.add(id));

            setExistingMemberIds(existingIds);
        }
    }, [open, myself, useTEM.teamMembers, chat, excludeUserIds]);

    // Reset state when modal closes
    useEffect(() => {
        if (!open) {
            setSearchQuery("");
            setSelectedMembers([]);
            setSelectedGroups([]);
            setGroupMode("sync");
            setGroupRole("viewer");
            setPreviews({});
            setErrorMessage(null);
        }
    }, [open]);

    // The server counts who a group would really bring (live, non-guest, on the team) and who is
    // already in; ask once per picked group.
    useEffect(() => {
        if (!open || !groupTarget || !accessToken) return;
        selectedGroups.forEach((grp) => {
            if (grp.groupId in previews) return;
            setPreviews((prev) => ({ ...prev, [grp.groupId]: null }));
            void previewGroupLink(accessToken, {
                group_id: grp.groupId,
                target_type: groupTarget.targetType,
                target_id: groupTarget.targetId,
            }).then((res) => setPreviews((prev) => ({ ...prev, [grp.groupId]: res })));
        });
    }, [open, groupTarget, accessToken, selectedGroups, previews]);

    // A multi-person DM holds ten people (MIP-2549): how many more this picker may take.
    // `null` is no limit (a group, a project). A DM becomes an MDM of the two plus the picks.
    const room =
        chat.chatType === 4
            ? Math.max(
                  MDM_MAX_MEMBERS - withoutDeletedUsers([...(chat.mdmMembers ?? [])]).length,
                  0
              )
            : chat.chatType === 1
              ? MDM_MAX_MEMBERS - 2
              : null;
    const atCap = room !== null && selectedMembers.length >= room;

    // Filter out existing members from the list
    const filteredMembers = teamMembers.filter((member) => {
        // Exclude existing members
        if (existingMemberIds.has(member.userId)) {
            return false;
        }

        const query = searchQuery.toLowerCase();
        return (
            member.userName.toLowerCase().includes(query) ||
            member.userEmail.toLowerCase().includes(query)
        );
    });

    // People of a group the picker can add by hand: on the team roster, not already in.
    const localToAdd = (grp: MentionGroup): string[] => {
        const roster = new Set(teamMembers.map((m) => m.userId));
        return grp.memberUserIds.filter((id) => roster.has(id) && !existingMemberIds.has(id));
    };
    const toAddCount = (grp: MentionGroup): number => {
        const p = previews[grp.groupId];
        return p ? Math.max(p.eligible - p.alreadyIn, 0) : localToAdd(grp).length;
    };
    const filteredGroups = linkableGroups.filter((grp) => {
        const query = searchQuery.toLowerCase().replace(/^@/, "");
        return (
            grp.groupName.toLowerCase().includes(query) ||
            (grp.description ?? "").toLowerCase().includes(query)
        );
    });
    const groupLabel = selectedGroups.map((grp) => `@${grp.groupName}`).join(", ");
    const groupsCount = selectedGroups.reduce((sum, grp) => sum + toAddCount(grp), 0);
    const groupsAlreadyIn = selectedGroups.reduce(
        (sum, grp) => sum + (previews[grp.groupId]?.alreadyIn ?? 0),
        0
    );
    const syncing = !!groupTarget && groupTarget.canLink && groupMode === "sync";
    const handleToggleGroup = (grp: MentionGroup) =>
        setSelectedGroups((prev) =>
            prev.some((x) => x.groupId === grp.groupId)
                ? prev.filter((x) => x.groupId !== grp.groupId)
                : [...prev, grp]
        );

    const handleToggleMember = (member: UserProps) => {
        setSelectedMembers((prev) => {
            const isSelected = prev.some((m) => m.userId === member.userId);
            if (isSelected) {
                return prev.filter((m) => m.userId !== member.userId);
            } else if (room !== null && prev.length >= room) {
                return prev;
            } else {
                return [...prev, member];
            }
        });
    };

    const handleRemoveMember = (memberId: string) => {
        setSelectedMembers((prev) => prev.filter((m) => m.userId !== memberId));
    };

    const handleAddMembers = async () => {
        if (selectedMembers.length === 0 && selectedGroups.length === 0) {
            setErrorMessage(t.chat.modals.addMembers.errorMinimumMembers);
            return;
        }

        setIsLoading(true);
        setErrorMessage(null);

        try {
            const memberIds = selectedMembers.map((m) => m.userId);
            if (groupTarget && selectedGroups.length > 0) {
                if (syncing) {
                    // A link first: it is the part a person may be refused, and nothing has
                    // changed yet if it is.
                    for (const grp of selectedGroups) {
                        const res = await createGroupLink(accessToken ?? "", {
                            group_id: grp.groupId,
                            target_type: groupTarget.targetType,
                            target_id: groupTarget.targetId,
                            role: groupTarget.targetType === "project" ? groupRole : undefined,
                        });
                        if (!res.ok) {
                            setErrorMessage(
                                res.error ||
                                    fmt(t.common.groupLinks.linkFailed, {
                                        group: `@${grp.groupName}`,
                                    })
                            );
                            return;
                        }
                    }
                    onLinked?.();
                } else {
                    const seen = new Set(memberIds);
                    selectedGroups.forEach((grp) =>
                        localToAdd(grp).forEach((id) => {
                            if (!seen.has(id)) {
                                seen.add(id);
                                memberIds.push(id);
                            }
                        })
                    );
                }
            }
            if (memberIds.length === 0) {
                setOpen(false);
                return;
            }
            if (onAdd) {
                const ok = await onAdd(memberIds);
                if (ok === true) {
                    setOpen(false);
                } else {
                    setErrorMessage(ok || t.chat.modals.addMembers.errorAdd);
                }
                return;
            }
            await addMembersToChat(
                myself,
                chat,
                memberIds,
                useCM,
                (msg: string) => setErrorMessage(msg),
                setOpen
            );
        } catch (error) {
            console.error("Failed to add members:", error);
            setErrorMessage(t.chat.modals.addMembers.errorAdd);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <ModalFrame
            icon={<PersonAddIcon sx={{ color: g.accent.text }} />}
            open={open}
            size="md"
            title={heading ?? t.chat.modals.addMembers.title}
            zIndex={zIndex}
            actions={
                <>
                    <Button color="neutral" variant="plain" onClick={() => setOpen(false)}>
                        {t.chat.modals.addMembers.cancel}
                    </Button>
                    <Button
                        loading={isLoading}
                        disabled={
                            (selectedMembers.length === 0 && selectedGroups.length === 0) ||
                            isLoading
                        }
                        onClick={handleAddMembers}
                    >
                        {syncing && selectedMembers.length === 0 && selectedGroups.length > 0
                            ? fmt(t.common.groupLinks.linkButton, { group: groupLabel })
                            : t.chat.modals.addMembers.addMembers}
                    </Button>
                </>
            }
            onClose={() => setOpen(false)}
        >
            {/* Current chat info */}
            {chat.chatType === 1 && chat.dmPartnerUser && (
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 2,
                        p: 1.5,
                        borderRadius: g.radius.md,
                        backgroundColor: g.accent.subtle,
                        border: `1px solid ${g.accent.border}`,
                    }}
                >
                    <AvatarWithStatus
                        avatarUser={useTEM.teamMemberProfiles[chat.dmPartnerUser.userId]}
                        isYou={myself.userId === chat.dmPartnerUser.userId}
                        myself={myself}
                        setMyself={setMyself}
                        showNameAndEmail={false}
                        socket={socket}
                        useCM={useCM}
                        useUISM={useUISM}
                    />
                    <Box>
                        <Typography level="body-sm" sx={{ color: g.text.primary }}>
                            {t.chat.modals.addMembers.currentConversationWith}
                        </Typography>
                        <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                            {chat.dmPartnerUser.userName}
                        </Typography>
                    </Box>
                </Box>
            )}
            {chat.chatType === 4 && chat.mdmMembers && chat.mdmMembers.length > 0 && (
                <Box
                    sx={{
                        mb: 2,
                        p: 1.5,
                        borderRadius: g.radius.md,
                        backgroundColor: g.accent.subtle,
                        border: `1px solid ${g.accent.border}`,
                    }}
                >
                    <Typography level="body-sm" sx={{ color: g.text.primary, mb: 0.5 }}>
                        {t.chat.modals.addMembers.currentMembers}
                    </Typography>
                    <Typography level="body-xs" sx={{ color: g.text.secondary }}>
                        {chat.mdmMembers.map((m) => m.userName).join(", ")}
                    </Typography>
                </Box>
            )}

            {/* The limit, and what a new member sees (MIP-2549). A DM becomes a NEW, empty
                multi-person DM, so only an existing one has earlier messages to show. */}
            {room !== null && (
                <Typography
                    level="body-xs"
                    role="status"
                    sx={{ mb: 2, color: atCap ? g.warning.text : g.text.secondary }}
                >
                    {chat.chatType === 4 && `${t.chat.modals.mdmMembers.historyNote} `}
                    {atCap
                        ? fmt(t.chat.modals.mdmMembers.limitReached, { max: MDM_MAX_MEMBERS })
                        : fmt(t.chat.modals.mdmMembers.remaining, {
                              count: room - selectedMembers.length,
                          })}
                </Typography>
            )}

            {/* Selected Members Chips */}
            {(selectedMembers.length > 0 || selectedGroups.length > 0) && (
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 0.5,
                        mb: 2,
                        p: 1.5,
                        borderRadius: g.radius.md,
                        backgroundColor: g.accent.subtle,
                        border: `1px solid ${g.accent.border}`,
                    }}
                >
                    {selectedGroups.map((grp) => (
                        <Chip
                            key={`g${grp.groupId}`}
                            color="success"
                            size="sm"
                            sx={{ "--Chip-gap": "4px" }}
                            variant="soft"
                            endDecorator={
                                <CloseRoundedIcon
                                    sx={{ fontSize: 14, cursor: "pointer" }}
                                    aria-label={fmt(t.common.groupLinks.groupRowLabel, {
                                        group: `@${grp.groupName}`,
                                        count: toAddCount(grp),
                                    })}
                                    onClick={() => handleToggleGroup(grp)}
                                />
                            }
                        >
                            {`@${grp.groupName} · ${toAddCount(grp)}`}
                        </Chip>
                    ))}
                    {selectedMembers.map((member) => (
                        <Chip
                            key={member.userId}
                            color="primary"
                            size="sm"
                            sx={{ "--Chip-gap": "4px" }}
                            variant="soft"
                            endDecorator={
                                <CloseRoundedIcon
                                    sx={{ fontSize: 14, cursor: "pointer" }}
                                    onClick={() => handleRemoveMember(member.userId)}
                                />
                            }
                        >
                            {member.userName}
                        </Chip>
                    ))}
                </Box>
            )}

            {/* Search Input */}
            <SearchField
                sx={{ mb: 2 }}
                value={searchQuery}
                placeholder={
                    linkableGroups.length > 0
                        ? t.common.groupLinks.searchPlaceholder
                        : t.chat.modals.addMembers.searchPlaceholder
                }
                onChange={setSearchQuery}
            />

            {/* Member List */}
            <Box
                sx={{
                    maxHeight: "250px",
                    overflowY: "auto",
                    mb: 2,
                    borderRadius: g.radius.md,
                    backgroundColor: g.bg.subtle,
                    border: `1px solid ${g.border.subtle}`,
                }}
            >
                {filteredGroups.map((grp) => {
                    const isSelected = selectedGroups.some((x) => x.groupId === grp.groupId);
                    return (
                        <Clickable
                            key={`g${grp.groupId}`}
                            aria-checked={isSelected}
                            role="checkbox"
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1.5,
                                p: 1.5,
                                cursor: "pointer",
                                borderBottom: `1px solid ${g.border.subtle}`,
                                backgroundColor: isSelected ? g.accent.subtle : "transparent",
                                "&:hover": {
                                    backgroundColor: isSelected ? g.accent.subtle : g.hover,
                                },
                            }}
                            onActivate={() => handleToggleGroup(grp)}
                        >
                            <Checkbox
                                checked={isSelected}
                                color="primary"
                                sx={{ pointerEvents: "none" }}
                                variant="outlined"
                            />
                            <Box
                                sx={{
                                    width: 32,
                                    height: 32,
                                    flexShrink: 0,
                                    borderRadius: "50%",
                                    backgroundColor: g.success.subtle,
                                    color: g.success.text,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                <GroupsRoundedIcon sx={{ fontSize: 18 }} />
                            </Box>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <Typography
                                    level="body-sm"
                                    sx={{ fontWeight: 500, color: g.text.primary }}
                                >
                                    {`@${grp.groupName}`}
                                </Typography>
                                {grp.description && (
                                    <Typography
                                        level="body-xs"
                                        sx={{
                                            color: g.text.secondary,
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                        }}
                                    >
                                        {grp.description}
                                    </Typography>
                                )}
                            </Box>
                            <Chip color="success" size="sm" variant="soft">
                                {grp.memberCount}
                            </Chip>
                        </Clickable>
                    );
                })}
                {filteredMembers.length === 0 &&
                filteredGroups.length > 0 ? null : filteredMembers.length === 0 ? (
                    <Typography
                        level="body-sm"
                        sx={{ p: 3, textAlign: "center", color: g.text.tertiary }}
                    >
                        {searchQuery
                            ? t.chat.modals.addMembers.noMembersMatchingSearch
                            : t.chat.modals.addMembers.noMembersAvailable}
                    </Typography>
                ) : (
                    filteredMembers.map((member) => {
                        const isSelected = selectedMembers.some((m) => m.userId === member.userId);
                        const blocked = atCap && !isSelected;
                        return (
                            <Clickable
                                key={member.userId}
                                aria-checked={isSelected}
                                aria-disabled={blocked || undefined}
                                role="checkbox"
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 1.5,
                                    p: 1.5,
                                    cursor: blocked ? "not-allowed" : "pointer",
                                    opacity: blocked ? 0.5 : 1,
                                    borderBottom: `1px solid ${g.border.subtle}`,
                                    backgroundColor: isSelected ? g.accent.subtle : "transparent",
                                    "&:hover": {
                                        backgroundColor: isSelected ? g.accent.subtle : g.hover,
                                    },
                                    "&:last-child": { borderBottom: "none" },
                                }}
                                onActivate={() => handleToggleMember(member)}
                            >
                                <Checkbox
                                    checked={isSelected}
                                    color="primary"
                                    sx={{ pointerEvents: "none" }}
                                    variant="outlined"
                                />
                                <AvatarWithStatus
                                    avatarUser={useTEM.teamMemberProfiles[member.userId]}
                                    isYou={myself.userId === member.userId}
                                    myself={myself}
                                    setMyself={setMyself}
                                    showNameAndEmail={false}
                                    socket={socket}
                                    useCM={useCM}
                                    useUISM={useUISM}
                                />
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <Typography
                                        level="body-sm"
                                        sx={{
                                            fontWeight: 500,
                                            color: g.text.primary,
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                        }}
                                    >
                                        {member.userName}
                                    </Typography>
                                </Box>
                            </Clickable>
                        );
                    })
                )}
            </Box>

            {groupTarget && selectedGroups.length > 0 && (
                <GroupLinkChoice
                    alreadyIn={groupsAlreadyIn}
                    canLink={groupTarget.canLink}
                    count={groupsCount}
                    groupLabel={groupLabel}
                    groups={selectedGroups}
                    mode={groupMode}
                    nameOf={(id) => teamMembers.find((m) => m.userId === id)?.userName}
                    place={groupTarget.targetType === "project" ? "project" : "chat"}
                    popupZIndex={zIndex + 1}
                    privatePlace={groupTarget.isPrivate}
                    role={groupRole}
                    roles={groupTarget.roles}
                    onModeChange={setGroupMode}
                    onRoleChange={setGroupRole}
                />
            )}

            {/* Selected Count */}
            {(selectedMembers.length > 0 || selectedGroups.length === 0) && (
                <Typography
                    level="body-xs"
                    sx={{
                        mb: 2,
                        color: selectedMembers.length >= 1 ? g.accent.text : g.text.tertiary,
                    }}
                >
                    {fmt(t.chat.modals.addMembers.membersSelected, {
                        count: selectedMembers.length,
                    })}
                </Typography>
            )}

            {/* Error Alert */}
            {errorMessage && (
                <Alert color="danger" sx={{ mb: 2 }}>
                    {errorMessage}
                </Alert>
            )}
        </ModalFrame>
    );
};
