import { memo, useCallback, useMemo, useState } from "react";
import NotificationsPausedRoundedIcon from "@mui/icons-material/NotificationsPausedRounded";
import { Box, Stack, Typography } from "@mui/joy";

import { UserProfile } from "../../../features/admin/components/modals/userProfileDialog";
import { fmt, useTranslation } from "../../../i18n";
import { initialOf } from "../../../utils/initials";
import { AppTooltip } from "../AppTooltip";
import { Clickable } from "../Clickable";
import { PRESENCE_COLOR } from "../misc/presenceColor";
import { PulseDot } from "../misc/PulseDot";
import { plainButtonSx } from "../plainButtonStyles";
import { useAvatarContext, useUserProfile } from "./AvatarContext";
import { avatarPx } from "./avatarSize";
import { AvatarSize, BaseAvatar } from "./BaseAvatar";

const MEDIA_URL = import.meta.env.VITE_MEDIA_ROOT_DJANGO;

type UserAvatarProps = {
    userId: string | number | null | undefined;
    /** A step of the avatar scale (preferred) or a pixel size. Default 32. */
    size?: AvatarSize | number;
    /** When true, clicking opens the user-profile modal. Default true. */
    clickable?: boolean;
    /** Render the user's display name and email next to the avatar. */
    showNameAndEmail?: boolean;
    /**
     * Render the online/offline status dot at the avatar's bottom-right.
     * Default `true`. Set to `false` for dense surfaces (task node
     * cards, table cells) where presence is noise and the dot crowds
     * the layout.
     */
    showPulseDot?: boolean;
    /**
     * Optional initial override (e.g. chat-name initials in GM/PM bubbles
     * where the avatar represents the chat itself, not a single user).
     * When unset, falls back to the user's name -> `fallbackName` -> email -> "?".
     */
    fallbackInitial?: string;
    /**
     * The name the surrounding row already shows for this person (a stored
     * `assigneeName`, `sender.userName`, a DM's partner name). The roster that
     * `userId` resolves through loads lazily, so for its first moments there
     * is no profile, and without this the avatar read "?" next to a name that
     * is printed right beside it (MIP-1244). The live profile still wins once
     * it arrives; this only fills the gap.
     */
    fallbackName?: string | null;
};

// Empty / null / undefined path -> `undefined` so the browser does not
// fire a request to `${MEDIA_URL}/` and briefly render the broken-image
// glyph. Joy's <Avatar> falls back to the `children` (initials) when
// `src` is undefined or fails to load.
const buildSrc = (path: string | null | undefined): string | undefined => {
    if (!path) return undefined;
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    if (!MEDIA_URL) return undefined;
    return `${MEDIA_URL}/${path}`;
};

const buildInitial = (
    fallbackInitial: string | undefined,
    userName: string | undefined,
    userEmail: string | undefined,
    fallbackName: string | null | undefined
): string => {
    const candidates = [fallbackInitial, userName, fallbackName, userEmail];
    for (const candidate of candidates) {
        if ((candidate ?? "").trim().length > 0) return initialOf(candidate);
    }
    return "?";
};

const UserAvatarInner = (props: UserAvatarProps) => {
    const {
        userId,
        size,
        clickable = true,
        showNameAndEmail,
        showPulseDot = true,
        fallbackInitial,
        fallbackName,
    } = props;

    const ctx = useAvatarContext();
    const profile = useUserProfile(userId);
    const { t } = useTranslation();

    const [openUserProfile, setOpenUserProfile] = useState(false);

    const _size = avatarPx(size);

    const isYou = useMemo(
        () => userId != null && String(userId) === String(ctx.myself.userId),
        [userId, ctx.myself.userId]
    );

    const isOnline = useMemo(() => {
        if (isYou) return ctx.myself.isOfflineForced !== "true";
        if (!profile) return false;
        return profile.isOnline === true && profile.isOfflineForced !== "true";
    }, [isYou, ctx.myself.isOfflineForced, profile]);

    // Slack-style "notifications paused" moon badge. Self reads the reactive
    // hook value off context so it flips instantly on pause/resume; others
    // read the flag their teammate's heartbeat broadcast into
    // `teamMemberProfiles` (≤60s, matching `isOnline` freshness).
    const isPaused = isYou
        ? ctx.selfNotificationsPaused === true
        : profile?.isNotificationsPaused === true;

    const src = useMemo(
        () => buildSrc(isYou ? ctx.myself.avatarImgPath : profile?.avatarImgPath),
        [isYou, ctx.myself.avatarImgPath, profile?.avatarImgPath]
    );

    const initial = useMemo(
        () =>
            buildInitial(
                fallbackInitial,
                isYou ? ctx.myself.userName : profile?.userName,
                isYou ? ctx.myself.userEmail : profile?.userEmail,
                fallbackName
            ),
        [
            fallbackInitial,
            fallbackName,
            isYou,
            ctx.myself.userName,
            ctx.myself.userEmail,
            profile?.userName,
            profile?.userEmail,
        ]
    );

    const displayName = isYou ? ctx.myself.userName : profile?.userName;
    const displayEmail = isYou ? ctx.myself.userEmail : profile?.userEmail;

    const handleOpen = useCallback(() => {
        if (clickable) setOpenUserProfile(true);
    }, [clickable]);

    // Memoise the JSX so context churn (the `teamMemberProfiles`
    // reference flipping every minute when nothing changed for *this*
    // user) does not produce DOM updates. Keys are the primitive slices
    // we render, so the memo only invalidates on real changes.
    // Status dot scales with avatar size so it stays proportional on
    // tiny chat-list thumbnails (24px) all the way up to large profile
    // cards (64px+). Floor at 6px so it never disappears.
    const dotSize = Math.max(6, Math.round(_size * 0.3));
    // The avatar is a circle inscribed in a square bounding box. Pinning
    // the dot at `right: 0; bottom: 0` puts it at the *square's* corner,
    // which is `radius * (sqrt(2) - 1) ≈ 0.41 * radius` outside the
    // visible circle. That gap is invisible on a 32px avatar (the dot
    // bridges it) but on a 64px+ avatar the dot ends up floating in the
    // empty corner. Inset proportionally so the dot's centre lands on
    // (or just inside) the circle's bottom-right edge at every size.
    const dotInset = Math.max(0, Math.round((_size - 32) * 0.18));
    // Joy's Avatar at `size="sm"` (its 32px preset) doesn't fully fill
    // its bounding box: the component's built-in baseline leaves ~6px
    // empty below the visible circle and ~1px to the right. Below the
    // "sm" threshold the avatar is compressed enough by sx that the gap
    // closes (size=26 lands perfectly without correction). Ramping the
    // correction in smoothly across 26..32 matches both ends; capping
    // at the size=32 values keeps the dot near the visible circle for
    // larger avatars rather than over-correcting it inward.
    const avatarBaselineBottom = Math.max(0, Math.min(6, _size - 26));
    const avatarBaselineRight = Math.max(0, Math.min(1, _size - 31));

    // Somebody from another team wears their team's icon. Without it their
    // face is indistinguishable from a colleague's, and the whole point of
    // a cross-team share is knowing whose side of the wall a person is on
    // before you write to them. Top-left, because bottom-right is presence
    // and the two must never overlap.
    const homeTeam = isYou || profile?.isExternal !== true ? undefined : profile;
    const badgeSize = Math.max(10, Math.round(_size * 0.4));
    const badgeSrc = buildSrc(homeTeam?.homeTeamImgPath);
    const badgeTitle = homeTeam?.homeTeamName || homeTeam?.userName || "";

    // Paused-notifications badge: top-RIGHT, the only free corner (top-left is
    // the cross-team badge, bottom-right is the presence dot). Sized off the
    // same ratio as the team badge so the two corners look balanced.
    const pauseBadgeSize = Math.max(11, Math.round(_size * 0.42));
    const displayNameForBadge = isYou ? ctx.myself.userName : profile?.userName;
    const pauseTitle = isYou
        ? t.services.notifications.pause.selfTooltip
        : fmt(t.services.notifications.pause.avatarTooltip, {
              name: displayNameForBadge || "",
          });

    const avatarJsx = useMemo(
        () => (
            <Stack direction="row" spacing={1}>
                <Clickable
                    height={_size}
                    label={clickable ? displayName || undefined : undefined}
                    position="relative"
                    width={_size}
                    // Not clickable: an inert box, not a button that does nothing.
                    onActivate={clickable ? handleOpen : undefined}
                >
                    <BaseAvatar size={_size} src={src}>
                        {initial}
                    </BaseAvatar>
                    {showPulseDot && (
                        <Box
                            bottom={dotInset + avatarBaselineBottom}
                            height={dotSize}
                            position="absolute"
                            right={dotInset + avatarBaselineRight}
                            // PulseDot ships with `marginLeft: 4px` for the inline-
                            // beside-text usage; zero it out here so the dot fills
                            // the wrapper exactly and lands at the avatar's bottom-
                            // right corner regardless of avatar size.
                            sx={{ "& > span": { marginLeft: 0 } }}
                            width={dotSize}
                        >
                            <PulseDot
                                color={isOnline ? PRESENCE_COLOR.online : PRESENCE_COLOR.offline}
                                size={dotSize}
                            />
                        </Box>
                    )}
                    {homeTeam && (
                        // The team's name is the badge's accessible name, so a
                        // reader can tell WHICH team and a screen reader says
                        // it. The hover hint used to be a native `title` on an
                        // element with `pointer-events: none` — a hint that
                        // could never fire, on the one mark whose job is to
                        // answer "who is this person". Pointer events are back
                        // on: the click still opens the profile, because the
                        // handler is on the wrapper this bubbles to.
                        <AppTooltip title={badgeTitle}>
                            <BaseAvatar
                                aria-label={badgeTitle}
                                size={badgeSize}
                                src={badgeSrc}
                                sx={{
                                    position: "absolute",
                                    top: -2,
                                    left: -2,
                                    fontSize: Math.max(7, Math.round(badgeSize * 0.6)),
                                    border: "1.5px solid",
                                    borderColor: "background.surface",
                                }}
                            >
                                {initialOf(badgeTitle)}
                            </BaseAvatar>
                        </AppTooltip>
                    )}
                    {isPaused && (
                        <AppTooltip title={pauseTitle}>
                            <Box
                                aria-label={pauseTitle}
                                sx={{
                                    position: "absolute",
                                    top: -2,
                                    right: -2,
                                    height: pauseBadgeSize,
                                    width: pauseBadgeSize,
                                    borderRadius: "50%",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    bgcolor: "background.surface",
                                    border: "1.5px solid",
                                    borderColor: "background.surface",
                                    color: "warning.400",
                                }}
                            >
                                <NotificationsPausedRoundedIcon
                                    sx={{ fontSize: pauseBadgeSize }}
                                />
                            </Box>
                        </AppTooltip>
                    )}
                </Clickable>
                {showNameAndEmail === true && (
                    <Typography
                        component="button"
                        fontWeight="bold"
                        sx={[plainButtonSx, { pl: "5px", pt: "3px", userSelect: "text" }]}
                        onClick={handleOpen}
                    >
                        {displayName} - {displayEmail}
                    </Typography>
                )}
            </Stack>
        ),
        [
            _size,
            dotSize,
            dotInset,
            avatarBaselineBottom,
            avatarBaselineRight,
            clickable,
            src,
            initial,
            isOnline,
            isPaused,
            pauseBadgeSize,
            pauseTitle,
            homeTeam,
            badgeSize,
            badgeSrc,
            badgeTitle,
            showNameAndEmail,
            showPulseDot,
            displayName,
            displayEmail,
            handleOpen,
        ]
    );

    return (
        <div>
            {avatarJsx}
            {/* Lazy-mount the modal: render the heavy `<UserProfile>` subtree
                only when the user actually clicks. Hundreds of avatars on
                screen (chat list, task table, etc.) would otherwise each
                instantiate a closed modal subtree just to keep it hidden. */}
            {openUserProfile && (
                <UserProfile
                    isYou={isYou}
                    myself={ctx.myself}
                    openUserProfile={openUserProfile}
                    setMyself={ctx.setMyself}
                    setOpenUserProfile={setOpenUserProfile}
                    socket={ctx.socket}
                    useCM={ctx.useCM}
                    user={profile}
                    useUISM={ctx.useUISM}
                />
            )}
        </div>
    );
};

UserAvatarInner.displayName = "UserAvatar";

export const UserAvatar = memo(UserAvatarInner);
