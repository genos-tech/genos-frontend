/** What genos-api says about huddles, the calls inside a chat (MIP-3532). */

/** `id` is the person's place in this huddle: LiveKit knows them by it, not by `userId`. */
export type HuddlePerson = { id: string; userId: string };

/** The part a live marker needs. The socket events carry this much and no more. */
export type LiveHuddle = {
    huddleId: string;
    channelId: string;
    participants: readonly HuddlePerson[];
    maxParticipants?: number;
    /** 1 is a direct message. */
    channelKind?: number;
    /** In the list only: since it started, by the server's clock. */
    ageSeconds?: number;
};

/** A direct-message huddle that ended without me. */
export type MissedHuddle = { huddleId: string; channelId: string; callerId: string };

/** Somebody in a running huddle rings me into it (MIP-3965). */
export type RingIn = {
    huddleId: string;
    /** New for each ring. */
    ringId: string;
    callerId: string;
    ageSeconds: number;
    quiet: boolean;
};

/** What `GET huddles/live/` answers. */
export type LiveList = {
    huddles: LiveHuddle[];
    missed: MissedHuddle[];
    /** Of `huddles`: the ones I declined. */
    dismissed: string[];
    /** Of `huddles`: the ones that show without ringing. */
    quiet: string[];
    /** Of `huddles`: the ones somebody is ringing me into. */
    rings: RingIn[];
    /** Whether my plan lets me start one (MIP-4072). Joining is on every plan. */
    canStart: boolean;
};

export type JoinAnswer = {
    huddle: LiveHuddle;
    /** My own place in the huddle. */
    participantId: string;
    url: string;
    token: string;
};

/** Why a join was refused: the server's codes, then what we read from the status. */
export type RefusalCode =
    | "huddle_full"
    | "huddles_unavailable"
    | "huddle_minutes_used"
    | "huddle_total_minutes_used"
    /** The same code with `minutesOf`: a huddle uses the minutes of the person who started it. */
    | "huddle_my_minutes_used"
    | "huddle_starter_minutes_used"
    /** The server says `huddle_minutes_used`, with no minutes a month. */
    | "huddle_not_in_plan"
    /** The same code with `needsPlan`: nobody is in the huddle, and my plan starts none. */
    | "huddle_needs_plan"
    | "huddle_ended"
    | "huddle_demo"
    | "self_chat"
    | "archived"
    | "not_in_chat"
    | "too_many_tries"
    | "unreachable"
    | "failed";

export type DeviceName = "microphone" | "camera" | "screen";
export type DeviceTrouble = "blocked" | "missing" | "busy" | "other";
/** The camera may also fail at the background it was asked for. */
export type CameraTrouble = DeviceTrouble | "background";
export type DeviceProblem =
    | { device: DeviceName; trouble: DeviceTrouble }
    | { device: "camera"; trouble: "background" };

/** A picture that can be shown in a <video>. LiveKit's tracks fit; so does a test double. */
export type Picture = {
    attach: (element: HTMLMediaElement) => unknown;
    detach: (element: HTMLMediaElement) => unknown;
};

export type CallPerson = {
    /** `HuddlePerson.id`. */
    id: string;
    /** Null until we know whose place it is. */
    userId: string | null;
    isMe: boolean;
    speaking: boolean;
    micOn: boolean;
    camera: Picture | null;
    screen: Picture | null;
};

/**
 * - connecting: until the others can be heard
 * - connected
 * - reconnecting: LiveKit mends the connection itself
 * - lost: it gave up; we join again
 * - moved: another tab or device took the call over
 */
export type CallPhase = "connecting" | "connected" | "reconnecting" | "lost" | "moved";

/** The one window a call has: the call window, the line at the top, or the mini window. */
export type CallWindow = "call" | "bar" | "mini";

/** The tabs of the panel beside the call window's pictures. */
export type PanelTab = "chat" | "people" | "together";

export type Call = {
    channelId: string;
    chatName: string;
    huddleId: string;
    phase: CallPhase;
    /** When I first got in; kept through a reconnect. */
    joinedAt: number | null;
    /** When the connection broke. */
    brokenAt: number | null;
    /** Lost, and nothing tries again by itself: it takes "Rejoin", or the browser coming online. */
    retriesStopped: boolean;
    /** Since when nobody else is here; "Stay" starts it again. */
    aloneSince: number | null;
    people: readonly CallPerson[];
    problem: DeviceProblem | null;
    /** The background is being put on: it takes a moment the first time. */
    backgroundStarting?: boolean;
    /** The browser wants a click before it plays sound. */
    soundBlocked: boolean;
    window: CallWindow;
    /** What the panel shows; null is closed. Until chosen: the chat on a computer, closed on a phone. */
    panel?: PanelTab | null;
    /** What others put on the call and I have seen, by `thingKey`. */
    seenShared?: readonly string[];
    /** I started a direct-message huddle: the other person's device rings until this time. */
    ringingUntil?: number | null;
};
