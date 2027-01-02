import { ProjectLabelProps } from "./tasks";

// User Props
export type UserProps = {
    teamId: string;
    teamName: string;
    userId: string;
    userName: string;
    userEmail: string;
    avatarImgPath: string;
    tsLastSeen: string;
    isOnline?: boolean;
    tsJoined: string;
    customStatus?: string;
    /** Absolute UTC ISO instant at which `customStatus` auto-clears — Slack's
     *  "clear status after". Unlike the private pause expiry, this rides to
     *  EVERYONE (heartbeat + all four roster surfaces) so teammates read
     *  "back Tue 9 AM". `null`/absent = the status never expires. A past value
     *  means expired: the status is masked at read time (`isStatusExpired`),
     *  and the owner's own client PUT-clears both fields so the DB converges —
     *  the same lazy-at-read-time discipline as the snooze/pause fields. */
    customStatusExpiry?: string | null;
    isOfflineForced?: string;
    // The user's self-declared JOB TITLE ("Engineer"), set via the
    // UserProfileRole picker. NOT a permission — see `memberRole` below.
    role?: string;
    // Permission role within the entity this payload came from:
    // "editor" or "viewer". Absent on payloads that don't carry
    // membership context (and on any pre-feature cached response), which
    // `resolveDisplayRole` treats as viewer.
    //
    // The OWNER is never encoded here — ownership lives in the entity's
    // owner id, so an owner's row reads "viewer". Always render through
    // `resolveDisplayRole` (utils/memberRoles.ts), never raw.
    memberRole?: string;
    /** IANA zone the user PICKED as their location ("Asia/Tokyo"). Its
     *  city component is the location label, and it wins over `timezone`
     *  for local time — see `resolveDisplayZone` in utils/userTimezone. */
    currentLocation?: string;
    /** IANA zone their BROWSER last reported. Written on every boot by
     *  `useReportBrowserTimezone`, so it tracks where someone actually
     *  is; used for local time only when they haven't picked a location. */
    timezone?: string;
    /** Whether this person shares their location. `false` = they opted out,
     *  so the server has already blanked `currentLocation`/`timezone` for
     *  everyone but themselves — the flag only reaches the client so the
     *  profile editor can show the toggle in the right state on the OWNER's
     *  own card. Absent on cached/pre-feature rows; treat that as shared
     *  (the server default), matching how the field is only ever read on the
     *  self-view. See `CustomUser.location_shared` server-side. */
    locationShared?: boolean;
    /** Free-text self-introduction, rendered as restricted markdown by
     *  `ProfileMarkdown`. Capped at 500 characters server-side. */
    aboutMe?: string;
    isSystemUser?: boolean;
    /** This person belongs to ANOTHER team and is in this roster only
     *  because a cross-team share put the two of you on the same object.
     *  Server-decided (`GetTeamMembersView`). `teamId` above stays the team
     *  whose roster this row was fetched for — that is the key the client
     *  caches and reads by — so their real team travels in `homeTeam*`.
     *  Conflating the two is what makes another company's staff read as
     *  your own colleague, which the avatar's team badge exists to prevent.
     *
     *  Recognizing them is not the same as being able to hand them things:
     *  they must not appear in pickers that ADD a member to something
     *  (chats, folders, projects), because the server refuses. */
    isExternal?: boolean;
    homeTeamId?: string;
    homeTeamName?: string;
    homeTeamImgPath?: string;
    /** Slack-style "pause notifications" indicator, broadcast on the presence
     *  heartbeat like `isOnline`/`isOfflineForced`. `true` while the user has
     *  an active one-shot or scheduled pause; drives the moon badge on their
     *  avatar. Only the boolean travels — the expiry/schedule stay private to
     *  the owner + server. Absent (pre-feature / never-paused rows) = not
     *  paused. Freshness matches presence: updated on the owner's next beat
     *  (≤60s), instant for self via `AvatarContext.selfNotificationsPaused`. */
    isNotificationsPaused?: boolean;
};

export type Team = {
    teamId: string;
    teamName: string;
    teamEmail: string;
    teamOwnerId: string;
    teamImgPath?: string;
    /** The caller reaches this team from OUTSIDE — as a project guest or
     *  through a cross-team share — so it is a shell with a deliberately
     *  narrowed roster rather than a membership. Server-decided
     *  (`GetMyTeamsView`). Member-only affordances must stay hidden here:
     *  they would offer actions the server refuses. Absent means member. */
    isGuest?: boolean;
};

// Response
export type SignInResponse = {
    username: string;
    user_id: string;
    email: string;
    access: string;
    message: string;
    profile_image_file_name: string;
    is_offline_forced: string;
    custom_status: string;
    role: string;
    current_location: string;
    // Opt-out for showing location to others; hydrates the profile toggle.
    // Optional so a server that predates the field doesn't break parsing.
    location_shared?: boolean;
    about_me: string;
    ts_joined_at: string;
    // A team-internal or test account: no analytics for it (MIP-2653). Optional: an older api
    // omits it.
    is_internal?: boolean;
};

export type DemoSignInResponse = SignInResponse & {
    team_id: string;
    team_name: string;
    is_demo: boolean;
    // Which content table actually seeded the workspace. The `lang` we POST is
    // a preference, not a guarantee — an unknown code degrades to "en" server
    // side — so this is the authority on what the visitor is looking at.
    // Optional: a server that predates the bilingual seeder omits it.
    lang?: string;
    // "pending" while the api builds the sample workspace in the background
    // (MIP-1879), "ready" when it is already there. Optional: an older api omits it.
    workspace_status?: "pending" | "ready";
};

export type SignUpResponse = {
    access: string;
    refresh: string;
    user: {
        username: string;
        email: string;
        id: string;
    };
    message: string;
};

export type SignUpVerificationResponse = {
    message: "verification_email_sent";
    email: string;
};

export type SignInUnverifiedResult = {
    kind: "unverified";
    email: string;
};

/** The password was right and this account has two-factor on: no session yet, only a
 *  five-minute token that the code step trades for one (MIP-2239). */
export type SignInMfaResult = {
    kind: "mfa";
    token: string;
    /** What the second step may offer: "totp", and "passkey" when one can work. */
    methods?: string[];
};

export type MyTeamResponse = {
    team_ids: number[];
};

export type FindTeamResponse = {
    exist: boolean;
    teamDetails: Team;
};

export type CreateTeamResponse = {
    teamDetails: Team;
    detail: string | null;
    hint: string | null;
};

export type ProjectProfileProps = {
    projectId: number;
    projectName: string;
    /** The team that OWNS the project. Differs from the viewer's team when
     *  the project was shared with theirs, which is what host-only
     *  controls in the profile modal key off. */
    teamId?: string;
    ownerUserId: string;
    profileImagePath: string;
    projectMembers: UserProps[];
    /** People from outside the team who are in this project: invited guests, and people admitted
     *  by a share. Same rows as `projectMembers`. Absent on an older server. */
    projectGuests?: UserProps[];
    isPrivate: boolean;
    isHidden?: boolean;
    /** The weekdays the project works, 1 = Monday ... 7 = Sunday (MIP-3182). */
    workingDays?: number[];
    tsCreatedAt: string;
    // Short uppercase code shown as the prefix in human-readable task
    // display IDs (the "GEN" in "GEN-42"). Editable from the project
    // profile modal; auto-derived on project create.
    code?: string | null;
    // Team-scoped labels currently assigned to this project. See
    // `ProjectLabelProps` in types/tasks.ts — these tag the PROJECT,
    // unlike the per-project tags that tag its tasks.
    projectLabels?: ProjectLabelProps[];
};

export type TeamProfileProps = {
    teamId: string;
    teamName: string;
    teamEmail: string;
    teamOwnerId: string;
    teamImgPath: string;
    teamMembers: UserProps[];
    tsCreatedAt: string;
    /** See `Team.isGuest` — the same server field, carried here because
     *  the profile modal is where team-membership actions live. */
    isGuest?: boolean;
};
