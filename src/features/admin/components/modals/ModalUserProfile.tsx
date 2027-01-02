import { useEffect, useRef, useState } from "react";
import EditIcon from "@mui/icons-material/Edit";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import QuestionAnswerRoundedIcon from "@mui/icons-material/QuestionAnswerRounded";
import {
    Box,
    Button,
    Card,
    FormControl,
    FormLabel,
    IconButton,
    Stack,
    Typography,
} from "@mui/joy";
import { useNavigate } from "react-router-dom";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { useOptionalAvatarContext } from "../../../../components/ui/avatars/AvatarContext";
import { BaseAvatar } from "../../../../components/ui/avatars/BaseAvatar";
import { rememberedPerson } from "../../../../components/ui/avatars/userDirectory";
import { CopyIconButton } from "../../../../components/ui/CopyIconButton";
import { EmojiPicker } from "../../../../components/ui/emoji/EmojiPicker";
import { FileSizeRejectionSnackbar } from "../../../../components/ui/feedback/FileSizeRejectionSnackbar";
import { ImageUploading } from "../../../../components/ui/feedback/ImageUploading";
import { useFileSizeGuard } from "../../../../components/ui/feedback/useFileSizeGuard";
import { useImageUpload } from "../../../../components/ui/feedback/useImageUpload";
import { ExternalChip } from "../../../../components/ui/misc/ExternalChip";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { MoreMenu } from "../../../../components/ui/MoreMenu";
import { PROFILE_MODAL_Z_INDEX } from "../../../../components/ui/styles/commonStyle";
import { useAuth } from "../../../../context/authState";
import { UserRepository } from "../../../../db/repositories/user";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useBusyAction } from "../../../../hooks/common/useBusyAction";
import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import { useTokenSession } from "../../../../hooks/common/useTokenSession";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { channelService } from "../../../../services/channel/channelService";
import { emitRequestError } from "../../../../services/requestErrorNotifier";
import { noRoomError } from "../../../../services/uploadRoomText";
import { g, rem } from "../../../../theme/tokens";
import { UserProps } from "../../../../types/admin";
import { ChannelKind, type Channel } from "../../../../types/channel";
import type { ChatProps } from "../../../../types/chat";
import { buildAvatarSrc } from "../../../../utils/avatarSrc";
import { extractYYYYMMDD } from "../../../../utils/dateUtils";
import { initialOf } from "../../../../utils/initials";
import { useBlockMenuItems } from "../../../safety/useBlockMenuItems";
import { useReportMenuItems } from "../../../safety/useReportMenuItem";
import { announceLeftForChat } from "../../services/leaveForChat";
import { loadTeamMemberInfo } from "../../services/loadTeamMemberInfo";
import { UserProfileAbout } from "./sub/UserProfileAbout";
import { UserProfileLocalTime } from "./sub/UserProfileLocalTime";
import { UserProfileLocation } from "./sub/UserProfileLocation";
import { UserProfileLocationShare } from "./sub/UserProfileLocationShare";
import { UserProfileRole } from "./sub/UserProfileRole";
import { UserProfileStatus } from "./sub/UserProfileStatus";

const base_url = import.meta.env.VITE_API_BASE_URL;

const labelSx = {
    color: g.text.secondary,
    fontSize: "0.7rem",
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    mb: 0.5,
} as const;

type UserProfileProps = {
    zIndex?: number;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    isYou: boolean;
    user?: UserProps;
    openUserProfile: boolean;
    setOpenUserProfile: (value: boolean) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
};
export const UserProfile = (props: UserProfileProps) => {
    const { setMyself, myself, isYou, user, openUserProfile, setOpenUserProfile, useCM } = props;

    const layer = props.zIndex ?? PROFILE_MODAL_Z_INDEX;
    const { accessToken } = useAuth();
    const navigate = useNavigate();
    const { t } = useTranslation();

    // Optional: this modal is also rendered from a few callsites that
    // pre-date the AvatarContextProvider (older sidebar paths, mention
    // popovers). When present we use the context to propagate avatar
    // updates to every other "you" avatar instantly; when absent we
    // simply skip the propagation and the next 60 s `popTeamUsersWorker`
    // tick will catch up.
    const avatarCtx = useOptionalAvatarContext();

    // Per-file size cap. Profile images are tiny by nature; the cap is
    // mostly a safety net against accidentally selecting a 4K RAW.
    const { rejection, dismissRejection, filterFiles } = useFileSizeGuard();

    const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
    const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);

    const [profileUser, setProfileUser] = useState<UserProps | undefined>(
        isYou === true ? myself : user
    );
    useEffect(() => {
        if (isYou === true) {
            setProfileUser(myself);
        } else {
            setProfileUser(user);
        }
    }, [user, myself, isYou]);

    // The roster row that opened this modal can be minutes-to-hours stale:
    // it's whatever `popTeamUsersWorker` last cached, so a colleague who
    // changed their location, status, or share toggle since then would
    // otherwise not update here until a full page reload. Re-fetch the
    // authoritative row each time the modal opens for someone else and
    // overlay it — the server applies the location-share gating, so what
    // lands here is exactly what this viewer is allowed to see. (Own card
    // reads live `myself`, so there's nothing to re-fetch.)
    const { getToken, sessionKey } = useTokenSession(accessToken);
    // Read when the fetch starts / lands; they must not restart it (a new `myself` or
    // `user` object arrives on every roster refresh).
    const myselfRef = useLatestRef(myself);
    const userRef = useLatestRef(user);
    useEffect(() => {
        if (!openUserProfile || isYou === true) return;
        const targetUserId = user?.userId;
        // A guest (invited, or from a connected team) has no member record in this team to
        // re-read: asking would only show an error.
        if (!targetUserId) return;
        if (userRef.current?.isExternal || userRef.current === rememberedPerson(targetUserId))
            return;

        let cancelled = false;
        (async () => {
            const fresh = (await loadTeamMemberInfo(
                myselfRef.current,
                targetUserId,
                getToken()
            )) as UserProps | undefined;
            // Guard against a stale response landing after the modal moved
            // on to a different user.
            if (cancelled || !fresh || String(fresh.userId) !== String(targetUserId)) return;
            setProfileUser((prev) => {
                const base = prev ?? userRef.current;
                return {
                    ...base,
                    ...fresh,
                    // getTeamMemberInfo doesn't carry join / last-seen
                    // timestamps (it returns ""), so keep whatever the roster
                    // row already had rather than blanking the joined date.
                    tsJoined: fresh.tsJoined || base?.tsJoined || "",
                    tsLastSeen: fresh.tsLastSeen || base?.tsLastSeen || "",
                };
            });
        })();
        return () => {
            cancelled = true;
        };
    }, [
        openUserProfile,
        isYou,
        user?.userId,
        myself.teamId,
        getToken,
        sessionKey,
        myselfRef,
        userRef,
    ]);

    // Someone from another team is in this roster because a share put you
    // on the same object, so their row is filed under YOUR team: reading
    // `teamId` / `teamName` off it would tell you they work here. Their own
    // team travels alongside, and it is the answer to the question this
    // modal is usually opened to settle.
    const isExternal = profileUser?.isExternal === true;
    const shownTeamId = isExternal ? profileUser?.homeTeamId : profileUser?.teamId;
    const shownTeamName = isExternal ? profileUser?.homeTeamName : profileUser?.teamName;

    // Profile image file upload manager
    const inputRef = useRef<HTMLInputElement | null>(null);
    const handleButtonClick = () => {
        inputRef.current?.click();
    };
    const toProfileFileName = (_originalFileName: string): string => {
        // Get the extension (including dot, e.g. ".png")
        // return `profile${ext}`;

        // use always "jpg"
        return `profile.jpg`;
    };
    const uploadSelectedFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFiles = event.target.files;
        if (!selectedFiles || selectedFiles.length !== 1) return;

        // Reject oversize images before we do any wrapping / fetch work.
        // Reset the input so the user can retry with a smaller file.
        const accepted = filterFiles(selectedFiles);
        if (accepted.length === 0) {
            event.target.value = "";
            return;
        }

        const tmpUserProfileImage = accepted[0]; // original File

        // NOTE: This is the static path and is referred from backend as well.
        //       So, need to check backend when you need to change it.
        const newName = toProfileFileName(tmpUserProfileImage.name);

        // Create a new File instance with the existing file data but new name
        const userProfileImage = new File([tmpUserProfileImage], newName, {
            type: tmpUserProfileImage.type,
            lastModified: tmpUserProfileImage.lastModified,
        });

        const formData = new FormData();
        formData.append("user_profile_image", userProfileImage);
        const uploadProfileImageResponse = await fetch(`${base_url}/user/profile/image/`, {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
            body: formData,
        });

        const uploadProfileImageData = await uploadProfileImageResponse.json();

        if (!uploadProfileImageResponse.ok) {
            throw (
                noRoomError(uploadProfileImageData) ?? new Error(t.admin.userProfile.uploadFailed)
            );
        } else {
            const newPath = uploadProfileImageData.profile_image_file_name as string;
            localStorage.setItem("avatarImgPath", newPath);
            const updatedMyself: UserProps = { ...myself, avatarImgPath: newPath };
            setMyself(updatedMyself);

            // Keep the team-members map in sync so every avatar of "you"
            // (chat bubbles, task rows, comments, etc.) reflects the
            // upload immediately instead of waiting up to 60 s for the
            // next `popTeamUsersWorker` tick.
            avatarCtx?.setTeamMemberProfiles((prev) => {
                const existing = prev[myself.userId];
                return {
                    ...prev,
                    [myself.userId]: {
                        ...(existing ?? updatedMyself),
                        avatarImgPath: newPath,
                    },
                };
            });

            // Write through to IndexedDB so the next reload starts
            // consistent — without this the local cache still serves the
            // pre-upload path until the next worker pop overwrites it.
            try {
                const userRepo = new UserRepository();
                const cached = avatarCtx?.teamMemberProfiles[myself.userId] ?? updatedMyself;
                await userRepo.saveUser({ ...cached, avatarImgPath: newPath });
            } catch (err) {
                console.error("Failed to persist avatar update to IndexedDB:", err);
            }
        }
    };
    const imageUpload = useImageUpload(uploadSelectedFile);

    const profileTitle =
        isYou === true
            ? t.admin.userProfile.myProfile
            : myself.userId !== profileUser?.userId
              ? profileUser?.userName
                  ? fmt(t.admin.userProfile.othersProfile, {
                        userName: profileUser.userName,
                    })
                  : t.admin.userProfile.profileFallback
              : t.admin.userProfile.myProfile;

    // Somebody else, and a person: who can be reported and blocked.
    const other =
        isYou === true ||
        !profileUser ||
        profileUser.userId === myself.userId ||
        profileUser.isSystemUser === true
            ? null
            : { userId: profileUser.userId, userName: profileUser.userName };
    const reportItems = useReportMenuItems(
        other && {
            subject: "person",
            item: { kind: "person", teamId: myself.teamId, userId: other.userId },
            person: other,
            hostZIndex: layer,
        }
    );
    const block = useBlockMenuItems(other, { hostZIndex: layer });
    const moreItems = [...reportItems, ...block.items];

    const openDmAction = useBusyAction();
    const openDm = () => {
        void openDmAction.run(async () => {
            if (!profileUser) return;
            // v3 DM open. Scan v3 snapshot for an
            // existing DM with this partner; if
            // none, ask the backend to create one
            // (`channelService.createChannel`'s
            // idempotency via `ChannelDirectPair`
            // returns the existing channel if it
            // already exists server-side but the
            // FE snapshot hasn't caught up yet).
            const snapshot = channelService.getSnapshot();
            let channel: Channel | undefined;
            for (const c of snapshot.channels.values()) {
                if (c.kind !== ChannelKind.DM) continue;
                const roster = snapshot.membersByChannel.get(c.id) ?? [];
                const ids = new Set(roster.map((m) => m.userId));
                if (ids.size === 2 && ids.has(myself.userId) && ids.has(profileUser.userId)) {
                    channel = c;
                    break;
                }
            }
            if (!channel) {
                try {
                    channel = await channelService.createChannel({
                        kind: ChannelKind.DM,
                        otherUserId: profileUser.userId,
                        teamId: myself.teamId,
                    });
                } catch (e) {
                    console.error("[ModalUserProfile] DM create failed:", e);
                    emitRequestError("serverMessage", t.admin.userProfile.dmOpenFailed);
                    return;
                }
            }
            if (!channel) return;
            const initialChat: ChatProps = {
                chatId: channel.id,
                chatName: profileUser.userName,
                chatType: 1,
                dmPartnerUser: profileUser,
                isPrivate: channel.isPrivate,
                lastReadMessageId: "",
                latestMessage: undefined as unknown as ChatProps["latestMessage"],
                latestMessageText: "",
                messages: [],
                profileImagePath: channel.profileImageUrl || undefined,
                TSLastMessage: channel.tsUpdated ?? channel.tsCreated ?? "",
            };
            useCM.setCurrentMainChat(initialChat);
            useCM.setIsMainChatVisible(true);
            setOpenUserProfile(false);
            navigate("/workspace/chat");
            announceLeftForChat();
        });
    };

    return (
        <>
            <FileSizeRejectionSnackbar rejection={rejection} onDismiss={dismissRejection} />
            <ModalFrame
                open={openUserProfile}
                size="profile"
                title={profileTitle}
                zIndex={layer}
                actions={
                    <>
                        <AppTooltip
                            title={
                                isYou === true
                                    ? t.admin.userProfile.dmToMyself
                                    : profileUser?.userName
                                      ? fmt(t.admin.userProfile.dmToUser, {
                                            userName: profileUser.userName,
                                        })
                                      : t.admin.userProfile.dmToUserFallback
                            }
                        >
                            <Button
                                color="neutral"
                                loading={openDmAction.busy}
                                size="sm"
                                variant="outlined"
                                startDecorator={
                                    <QuestionAnswerRoundedIcon
                                        sx={{ color: g.accent.text, fontSize: "18px" }}
                                    />
                                }
                                onClick={openDm}
                            >
                                {t.admin.userProfile.sendDm}
                            </Button>
                        </AppTooltip>
                        {moreItems.length > 0 && (
                            <MoreMenu
                                items={moreItems}
                                placement="bottom-end"
                                triggerSize={32}
                                zIndex={layer + 1}
                            />
                        )}
                    </>
                }
                flush
                fullScreenOnMobile
                onClose={() => setOpenUserProfile(false)}
            >
                {block.dialog}
                {/* `useFixedPosition` portals the picker to document.body
                        with position:fixed + z-index 99999, side-stepping both
                        the modal's `overflow: hidden` clipping and the zero-
                        height `<div className="relative">` anchor inside the
                        picker. `calc(50vw - 175px)` horizontally centers a
                        ~350px-wide emoji-mart picker on any viewport. */}
                <EmojiPicker
                    // customStatus is a plain string rendered in
                    // shortcode-blind surfaces — no team emoji here.
                    includeCustom={false}
                    pickerBottomPosition="20vh"
                    pickerLeftPosition="calc(50vw - 175px)"
                    setSelectedEmoji={setSelectedEmoji}
                    setShowEmojiPicker={setShowEmojiPicker}
                    showEmojiPicker={showEmojiPicker}
                    useFixedPosition
                />
                <Stack
                    spacing={3}
                    sx={{
                        display: "flex",
                        mx: "auto",
                        px: { xs: 2, md: 3 },
                        py: { xs: 1, md: 2 },
                        width: "100%",
                    }}
                >
                    <Card
                        sx={{
                            background: g.surface.default,
                            border: `1px solid ${g.border.default}`,
                            borderRadius: g.radius.md,
                            boxShadow: "none",
                            p: { xs: 2, md: 3 },
                        }}
                    >
                        <Stack
                            alignItems={{ xs: "stretch", md: "flex-start" }}
                            direction={{ xs: "column", md: "row" }}
                            spacing={{ xs: 2, md: 6 }}
                            sx={{ width: "100%", minWidth: 0 }}
                        >
                            <Box
                                sx={{
                                    position: "relative",
                                    display: "flex",
                                    flexShrink: 0,
                                    alignSelf: { xs: "center", md: "auto" },
                                }}
                            >
                                <ImageUploading active={imageUpload.uploading}>
                                    <BaseAvatar
                                        size={{ xs: "xxl", md: "hero" }}
                                        src={buildAvatarSrc(profileUser?.avatarImgPath)}
                                        sx={{
                                            fontSize: { xs: "36px", md: "48px" },
                                            border: `3px solid ${g.border.default}`,
                                            cursor: "pointer",
                                            transition: "all 0.3s ease",
                                            "&:hover": { transform: "scale(1.02)" },
                                        }}
                                        onClick={() => setOpenUserProfile(true)}
                                    >
                                        {initialOf(profileUser?.userName)}
                                    </BaseAvatar>
                                </ImageUploading>

                                {myself.userId === profileUser?.userId && (
                                    <Box
                                        sx={{
                                            position: "absolute",
                                            bottom: 0,
                                            right: 0,
                                        }}
                                    >
                                        <input
                                            ref={inputRef}
                                            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                                            multiple={false}
                                            style={{ display: "none" }}
                                            type="file"
                                            onChange={imageUpload.onFileChange}
                                        />
                                        <AppTooltip
                                            size="sm"
                                            title={t.admin.userProfile.editProfileImage}
                                        >
                                            <IconButton
                                                loading={imageUpload.uploading}
                                                size="sm"
                                                variant="soft"
                                                sx={{
                                                    background: g.accent.subtle,
                                                    border: `1px solid ${g.border.default}`,
                                                    transition: "all 0.2s ease",
                                                    "&:hover": {
                                                        background: g.accent.border,
                                                        transform: "scale(1.1)",
                                                    },
                                                }}
                                                onClick={handleButtonClick}
                                            >
                                                <EditIcon
                                                    sx={{
                                                        fontSize: "20px",
                                                        color: g.accent.text,
                                                    }}
                                                />
                                            </IconButton>
                                        </AppTooltip>
                                    </Box>
                                )}
                            </Box>

                            <Stack
                                spacing={2}
                                sx={{
                                    flexGrow: 1,
                                    minWidth: 0,
                                    width: "100%",
                                    maxWidth: "100%",
                                }}
                            >
                                <UserProfileStatus
                                    isYou={isYou}
                                    layer={layer}
                                    myself={myself}
                                    selectedEmoji={selectedEmoji}
                                    setMyself={setMyself}
                                    setSelectedEmoji={setSelectedEmoji}
                                    setShowEmojiPicker={setShowEmojiPicker}
                                    user={user}
                                />

                                {/* One row at every width: the copy button
                                            stays beside the address it copies,
                                            and a long address wraps inside its
                                            own column instead. */}
                                <Stack alignItems="center" direction="row" spacing={2}>
                                    <Typography
                                        component="a"
                                        href={`mailto:${profileUser?.userEmail}`}
                                        startDecorator={
                                            <EmailRoundedIcon
                                                fontSize="small"
                                                sx={{
                                                    color: g.accent.text,
                                                }}
                                            />
                                        }
                                        sx={{
                                            textDecoration: "none",
                                            color: g.text.primary,
                                            cursor: "pointer",
                                            transition: "all 0.2s ease",
                                            fontSize: rem(14),
                                            minWidth: 0,
                                            overflowWrap: "anywhere",
                                            "&:hover": {
                                                color: g.accent.text,
                                            },
                                        }}
                                    >
                                        {profileUser?.userEmail}
                                    </Typography>
                                    {profileUser?.userEmail && (
                                        <CopyIconButton
                                            sx={{ minHeight: 22, minWidth: 22 }}
                                            thing={t.admin.userProfile.emailAddress}
                                            value={profileUser.userEmail}
                                        />
                                    )}
                                </Stack>

                                {/* Where they are, what time it is
                                            there, and — on your own card — the
                                            share toggle: one question, so one
                                            row ("<Location> <Time> <Toggle>").
                                            Location and time read the same zone,
                                            so they agree by construction;
                                            neither is configured by hand in the
                                            normal case, because the browser
                                            reports the zone on every boot. */}
                                <Stack
                                    direction={{ xs: "column", sm: "row" }}
                                    spacing={{ xs: 1, sm: 2 }}
                                    sx={{ alignItems: { xs: "flex-start", sm: "center" } }}
                                >
                                    <UserProfileLocation
                                        layer={layer}
                                        myself={myself}
                                        setMyself={setMyself}
                                        user={profileUser}
                                    />
                                    <UserProfileLocalTime
                                        isSelf={myself.userId === profileUser?.userId}
                                        user={profileUser}
                                    />
                                    <UserProfileLocationShare
                                        myself={myself}
                                        setMyself={setMyself}
                                        user={profileUser}
                                    />
                                </Stack>

                                {/* Rendered by the child only when
                                            there's something to show, so the
                                            label has to be gated the same way
                                            or an empty "ABOUT" heading floats
                                            above nothing on other people's
                                            profiles. */}
                                {(profileUser?.aboutMe ||
                                    myself.userId === profileUser?.userId) && (
                                    <FormControl>
                                        <FormLabel sx={labelSx}>
                                            {t.admin.userProfile.about}
                                        </FormLabel>
                                        <UserProfileAbout
                                            myself={myself}
                                            setMyself={setMyself}
                                            user={profileUser}
                                        />
                                    </FormControl>
                                )}

                                {/* Team Name */}
                                {shownTeamName && (
                                    <FormControl>
                                        <FormLabel sx={labelSx}>
                                            {t.admin.userProfile.teamName}
                                        </FormLabel>
                                        <Stack
                                            direction="row"
                                            spacing={1}
                                            sx={{ alignItems: "center" }}
                                        >
                                            <Box
                                                sx={{
                                                    px: 1.5,
                                                    py: 0.75,
                                                    borderRadius: g.radius.md,
                                                    background: g.accent.subtle,
                                                    border: `1px solid ${g.border.default}`,
                                                    display: "inline-flex",
                                                    width: "fit-content",
                                                }}
                                            >
                                                <Typography
                                                    fontWeight={600}
                                                    sx={{
                                                        userSelect: "text",
                                                        color: g.text.primary,
                                                        fontSize: rem(14),
                                                    }}
                                                >
                                                    {shownTeamName}
                                                </Typography>
                                            </Box>
                                            {isExternal && (
                                                <ExternalChip
                                                    hint={t.admin.userProfile.externalHint}
                                                    label={t.admin.userProfile.externalBadge}
                                                />
                                            )}
                                        </Stack>
                                    </FormControl>
                                )}

                                {/* IDs Row */}
                                <Stack
                                    direction={{ xs: "column", sm: "row" }}
                                    spacing={2}
                                    sx={{ width: "100%", minWidth: 0 }}
                                >
                                    {shownTeamId && (
                                        <FormControl
                                            sx={{
                                                flex: 1,
                                                minWidth: 0,
                                                width: "100%",
                                            }}
                                        >
                                            <FormLabel sx={labelSx}>
                                                {t.admin.userProfile.teamId}
                                            </FormLabel>
                                            <Box
                                                sx={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: 0.5,
                                                    px: 1.5,
                                                    py: 0.5,
                                                    borderRadius: g.radius.sm,
                                                    background: g.hover,
                                                    border: `1px solid ${g.border.default}`,
                                                    overflow: "hidden",
                                                    width: "100%",
                                                    maxWidth: "100%",
                                                    minWidth: 0,
                                                }}
                                            >
                                                <Typography
                                                    fontWeight={600}
                                                    sx={{
                                                        flex: 1,
                                                        minWidth: 0,
                                                        userSelect: "text",
                                                        color: g.text.secondary,
                                                        fontSize: rem(11),
                                                        fontFamily: g.font.mono,
                                                        whiteSpace: "nowrap",
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                    }}
                                                >
                                                    {shownTeamId}
                                                </Typography>
                                                <CopyIconButton
                                                    thing={t.admin.userProfile.teamId}
                                                    value={shownTeamId ?? ""}
                                                    sx={{
                                                        flexShrink: 0,
                                                        minHeight: 22,
                                                        minWidth: 22,
                                                    }}
                                                />
                                            </Box>
                                        </FormControl>
                                    )}
                                    <FormControl
                                        sx={{
                                            flex: 1,
                                            minWidth: 0,
                                            width: "100%",
                                        }}
                                    >
                                        <FormLabel sx={labelSx}>
                                            {t.admin.userProfile.userId}
                                        </FormLabel>
                                        <Box
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 0.5,
                                                px: 1.5,
                                                py: 0.5,
                                                borderRadius: g.radius.sm,
                                                background: g.hover,
                                                border: `1px solid ${g.border.default}`,
                                                overflow: "hidden",
                                                width: "100%",
                                                maxWidth: "100%",
                                                minWidth: 0,
                                            }}
                                        >
                                            <Typography
                                                fontWeight={600}
                                                sx={{
                                                    flex: 1,
                                                    minWidth: 0,
                                                    userSelect: "text",
                                                    color: g.text.secondary,
                                                    fontSize: rem(11),
                                                    fontFamily: g.font.mono,
                                                    whiteSpace: "nowrap",
                                                    overflow: "hidden",
                                                    textOverflow: "ellipsis",
                                                }}
                                            >
                                                {profileUser?.userId}
                                            </Typography>
                                            <CopyIconButton
                                                sx={{ flexShrink: 0, minHeight: 22, minWidth: 22 }}
                                                thing={t.admin.userProfile.userId}
                                                value={profileUser?.userId ?? ""}
                                            />
                                        </Box>
                                    </FormControl>
                                </Stack>

                                {/* Role & Joined Row. Country used to
                                            sit between them; it is now the
                                            Location row above, which answers
                                            the same question more precisely
                                            and carries the timezone with it. */}
                                <Stack direction="column" spacing={2}>
                                    <FormControl sx={{ flex: 1 }}>
                                        <FormLabel sx={labelSx}>
                                            {t.admin.userProfile.role}
                                        </FormLabel>
                                        <UserProfileRole
                                            layer={layer}
                                            myself={myself}
                                            setMyself={setMyself}
                                            user={profileUser}
                                        />
                                    </FormControl>
                                    <FormControl sx={{ flex: 1 }}>
                                        <FormLabel sx={labelSx}>
                                            {t.admin.userProfile.joinedDate}
                                        </FormLabel>
                                        <Box
                                            sx={{
                                                display: "inline-flex",
                                                px: 1.5,
                                                py: 0.5,
                                                borderRadius: g.radius.sm,
                                                background: g.accent.subtle,
                                                border: `1px solid ${g.border.default}`,
                                                width: "fit-content",
                                            }}
                                        >
                                            <Typography
                                                fontWeight={600}
                                                sx={{
                                                    userSelect: "text",
                                                    color: g.text.primary,
                                                    fontSize: rem(13),
                                                }}
                                            >
                                                {profileUser &&
                                                profileUser?.tsJoined !== "" &&
                                                profileUser?.tsJoined !== "N/A"
                                                    ? extractYYYYMMDD(profileUser.tsJoined)
                                                    : t.admin.userProfile.notAvailable}
                                            </Typography>
                                        </Box>
                                    </FormControl>
                                </Stack>
                            </Stack>
                        </Stack>
                    </Card>
                </Stack>
            </ModalFrame>
        </>
    );
};
