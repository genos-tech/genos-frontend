import { useEffect, useState } from "react";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import { Button, Stack, Typography } from "@mui/joy";
import { Socket } from "socket.io-client";

import { useAuth } from "../../context/authState";
import { updateNoteRole } from "../../features/notes/common/services/updateNoteRole";
import { grantTeamFolderMembers } from "../../features/notes/team-notes/services/teamNoteFolderMembers";
import { fmt, useTranslation } from "../../i18n";
import {
    addMembersToGMWithNotice,
    addMembersToProjectWithNotice,
} from "../../services/addMembersWithNotice";
import {
    NonMemberMentionPayload,
    registerNonMemberMentionListener,
    unregisterNonMemberMentionListener,
} from "../../services/nonMemberMentionBus";
import { UserProps } from "../../types/admin";
import { Toast } from "../ui/feedback/Toast";

// Folder roles: 1 owner, 2 editor, 3 viewer.
const FOLDER_ROLE_EDITOR = 2;
// Note roles use the same 1/2/3 scale; sharing grants Viewer, matching
// the note-sharing dialog.
const NOTE_ROLE_VIEWER = 3;

type Props = {
    myself: UserProps;
    socket: Socket | null;
};

/**
 * "user-A isn't in project-X — add them?" after an @mention that can't
 * reach its recipient.
 *
 * Mounted once at App level and fed by the response interceptor, so it
 * covers every mention surface — task comments, task bodies, all three
 * note kinds, chat messages — without any of them knowing it exists.
 *
 * It PROMPTS rather than auto-adding: an @mention is a strong hint, but
 * adding someone to a project, channel or folder is a permissions
 * change and shouldn't happen implicitly from typing in a text field.
 *
 * Every scope is actionable, but they are granted differently: a
 * project and a channel take a member row, a team folder takes a ROLE,
 * and a personal note has no container at all — it gets SHARED. That is
 * why the action branches per scope rather than sharing one call.
 */
export const NonMemberMentionSnackbar = ({ myself, socket }: Props) => {
    const { t } = useTranslation();
    const { accessToken } = useAuth();
    const [pending, setPending] = useState<NonMemberMentionPayload | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        registerNonMemberMentionListener((payload) => setPending(payload));
        return () => unregisterNonMemberMentionListener();
    }, []);

    if (!pending) return null;

    const names = pending.users.map((u) => u.userName).join(", ");
    const isNote = pending.scopeKind === "personal_note";
    const strings = t.common.nonMemberMention;
    // Offered only to people who may add members there.
    const canAdd = pending.canAdd !== false;
    const addLabel = isNote
        ? strings.share
        : !pending.fromMessage
          ? strings.add
          : pending.scopeKind === "project"
            ? strings.addToProject
            : strings.addToChannel;
    const body = isNote
        ? strings.bodyShare
        : pending.fromMessage
          ? strings.notNotified
          : strings.body;

    const handleAdd = async () => {
        setBusy(true);
        const memberIds = pending.users.map((u) => u.userId);
        try {
            if (pending.scopeKind === "project") {
                await addMembersToProjectWithNotice({
                    accessToken,
                    memberIds,
                    myself,
                    projectId: Number(pending.scopeId),
                    projectName: pending.scopeName,
                    // A live socket is what delivers the inbox notice +
                    // web push to the people being added; without it
                    // they're added silently.
                    socket,
                });
            } else if (pending.scopeKind === "channel") {
                await addMembersToGMWithNotice({
                    channelId: pending.scopeId,
                    gmName: pending.scopeName,
                    memberIds,
                    socket,
                });
            } else if (pending.scopeKind === "team_folder") {
                // Team folder — grants a folder role rather than adding
                // to a member list. Editor matches what the folder's own
                // invite dialog defaults to, so the two paths agree.
                await grantTeamFolderMembers(
                    myself,
                    Number(pending.scopeId),
                    { userIds: memberIds, roleId: FOLDER_ROLE_EDITOR },
                    accessToken
                );
            } else {
                // Personal note — there's no container to join, so this
                // SHARES the note itself, one grant per person. Viewer
                // matches what the note-sharing dialog grants.
                await Promise.all(
                    memberIds.map((userId) =>
                        updateNoteRole(
                            myself,
                            1,
                            Number(pending.scopeId),
                            userId,
                            NOTE_ROLE_VIEWER,
                            accessToken
                        )
                    )
                );
            }
        } finally {
            setBusy(false);
            setPending(null);
        }
    };

    return (
        <Toast
            // No auto-hide: this asks a question, and a prompt that vanishes
            // mid-read is worse than none.
            duration={null}
            tone="warning"
            // The buttons sit under the text, not beside it: side by side they squeeze the
            // sentence into a few characters per line on a phone.
            actions={null}
            open
        >
            <Stack spacing={1}>
                <Typography level="body-sm">
                    {/* A note is SHARED, not joined — the two read very
                        differently and "add them to My note" is wrong. */}
                    {fmt(body, { names, scope: pending.scopeName || strings.thisChat })}
                </Typography>
                <Stack
                    direction="row"
                    flexWrap="wrap"
                    justifyContent="flex-end"
                    spacing={0.5}
                    useFlexGap
                >
                    {canAdd ? (
                        <Button
                            color="warning"
                            disabled={busy}
                            loading={busy}
                            size="sm"
                            startDecorator={<PersonAddAltRoundedIcon sx={{ fontSize: 16 }} />}
                            variant="solid"
                            onClick={() => void handleAdd()}
                        >
                            {addLabel}
                        </Button>
                    ) : null}
                    <Button
                        color="neutral"
                        size="sm"
                        variant="plain"
                        onClick={() => setPending(null)}
                    >
                        {strings.dismiss}
                    </Button>
                </Stack>
            </Stack>
        </Toast>
    );
};
