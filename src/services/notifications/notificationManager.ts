import { markBrowserNotifyHintDue } from "../../features/desktop/browserNotifyHint";
import { isBlockedPerson } from "../../features/safety/blockStore";
import {
    ACTIVITY_WAIT_MS,
    hasActivity,
    pageCardShown,
    PUSH_WAIT_MS,
    waitForCard,
    wasCardJustShown,
} from "./cardReceipts";
import { CATEGORY_BY_KEY, COARSE_FIELD, CoarseGroup, NotificationCategory } from "./categories";
import type { ElsewhereQuestion, HandedCard } from "./linkedApp";
import { openAppUrl } from "./openAppUrl";
import { PUSHED_WHILE_IN_USE, SERVER_PUSH_CATEGORY } from "./pushCategories";
import { isSnoozedNow, SnoozeSchedule } from "./snooze";
import {
    ActiveSurface,
    DEFAULT_NOTIFICATION_PREFERENCE,
    MissedEvent,
    MutedChatRef,
    MutedTargetInput,
    MutedTargetRef,
    MutedTargetType,
    NotificationDispatch,
    NotificationIntent,
    NotificationPreference,
} from "./types";
import { isAnotherWindowInUse, isWindowInUse } from "./windowInUse";

type PreferenceListener = (prefs: NotificationPreference) => void;
type ToastListener = (intent: NotificationIntent) => void;

interface ManagerOptions {
    /** Used to skip self-originated notifications. */
    currentUserId: string | null;
    /** Manager invokes this whenever prefs change so the React layer can
     *  PUT the patch to the backend (debounced upstream). */
    onPreferencesChange?: (patch: Partial<NotificationPreference>) => void;
    /** Invoked when a notification (browser or toast) is clicked. The React
     *  layer is responsible for navigating / orchestrating the destination
     *  surface; the manager just forwards the intent. */
    onOpenIntent?: (intent: NotificationIntent) => void;
    dedupeWindowMs?: number;
}

const DEFAULT_DEDUPE_MS = 30_000;
/** After this browser said that it was left, until the server surely knows: the linked app still
 *  leaves the card to it (MIP-3655). */
const LINKED_GRACE_MS = 1_000;
/** Above this many chats and pages, what was missed is one card for all of them (MIP-3690). */
export const CATCH_UP_CARDS = 5;
/** How many events the page remembers to have heard, so that catching up does not say them again. */
const HEARD_MAX = 1_000;

/** Which note table an intent's `noteId` belongs to, keyed by the activity
 *  surface it arrived on: 6 personal / 7 task / 8 chat → note type 1 / 2 / 3.
 *  The three tables have independent primary keys, so a bare note id names up
 *  to three different notes and the discriminator is what makes a note mute
 *  mean one note. Mirrors the server's `_NOTE_TYPE_BY_SURFACE`
 *  (`webpush_gating.py`) and the socket emitter's `_NOTE_CHAT_TYPE_TO_NOTE_TYPE`. */
const NOTE_TYPE_BY_SURFACE: Record<number, number> = { 6: 1, 7: 2, 8: 3 };

/** Identity of a `mutedTargets` entry: `(targetType, targetId)`, plus
 *  `noteType` for notes — see `NOTE_TYPE_BY_SURFACE`. Ignoring it would let
 *  muting task note 42 silently REPLACE the mute on personal note 42.
 *  `categories` is a mutable scope attribute and deliberately not part of
 *  identity, so re-muting with a different scope upserts. */
const isSameTarget = (
    entry: MutedTargetRef,
    targetType: MutedTargetType,
    targetId: string,
    noteType?: number
): boolean =>
    entry.targetType === targetType &&
    entry.targetId === targetId &&
    (targetType !== "note" || entry.noteType === noteType);

/** What an event is called on the server's side: the chat message, or else the activity. */
const eventOf = ({ messageId, pushKey }: NotificationIntent): string | undefined =>
    messageId ?? pushKey;

const isNotificationsApiSupported = (): boolean =>
    typeof window !== "undefined" &&
    typeof Notification !== "undefined" &&
    window.isSecureContext === true;

// Synchronous "can this browser receive Web Push?" check. Deliberately not only the async
// "subscribed" answer (`pushActive`), which is not there yet while the page starts.
const isPushCapable = (): boolean =>
    isNotificationsApiSupported() &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    typeof PushManager !== "undefined" &&
    Notification.permission === "granted";

// The Genos desktop app has a service worker and PushManager but no push service behind them
// (MIP-3502), so there the page raises every notification itself.
const isDesktopApp = (): boolean => typeof window !== "undefined" && !!window.genosDesktop;

const matchesActiveSurface = (
    intent: NotificationIntent,
    active: ActiveSurface | null
): boolean => {
    if (!active || !intent.source) return false;
    const src = intent.source;

    // Thread surface only matches thread intents (threadId on both sides).
    if (active.threadId !== undefined && src.threadId !== undefined) {
        return (
            active.threadId === src.threadId &&
            active.chatId === src.chatId &&
            active.chatType === src.chatType
        );
    }

    // Task preview matches task-comment intents only — the comment thread
    // and the comment-reaction stream are the conversation surface for an
    // open task, so a toast for a comment you're already reading would be
    // redundant. Mentions and chat broadcasts that happen to be linked to
    // the same task (e.g. the PM "task created" card you get pinged for
    // immediately after creating the task) are intentionally NOT
    // suppressed by this rule — those carry information the preview pane
    // doesn't render (the inline @assignee mention, etc.) and the user
    // expects to see the toast confirming the broadcast went out.
    if (
        active.taskId !== undefined &&
        src.taskId !== undefined &&
        intent.category === "task_comments"
    ) {
        if (active.taskId === src.taskId) return true;
    }

    // Main chat surface matches non-thread chat intents.
    if (
        active.chatId !== undefined &&
        active.chatType !== undefined &&
        src.chatId === active.chatId &&
        src.chatType === active.chatType &&
        src.threadId === undefined
    ) {
        return true;
    }

    return false;
};

/**
 * Pure (no React) class that owns:
 *
 *  - the in-memory copy of the user's notification preferences
 *  - the per-message dedupe map
 *  - the current "active surface" (which chat / thread / task is on screen)
 *
 * `notify(intent)` runs the full gate and either:
 *   - drops the intent (returning the reason),
 *   - emits a toast event for the React layer to render in-app (the window is in use), or
 *   - leaves the card to the push, or raises a `Notification` (it is not in use).
 */
export class NotificationManager {
    private currentUserId: string | null;
    private prefs: NotificationPreference;
    private readonly seenIds = new Map<string, number>();
    private readonly dedupeWindowMs: number;
    private activeSurface: ActiveSurface | null = null;
    private readonly heard = new Set<string>();
    private readonly prefListeners = new Set<PreferenceListener>();
    private readonly toastListeners = new Set<ToastListener>();
    private onPreferencesChange?: (patch: Partial<NotificationPreference>) => void;
    private onOpenIntent?: (intent: NotificationIntent) => void;
    // Is this browser registered for Web Push? `null` until the first answer. With `false` no push
    // will come, and the page raises every card at once.
    private pushActive: boolean | null = null;
    // Events whose card may still come from the push, by intent id.
    private readonly waiting = new Map<string, NotificationIntent>();
    // Has the person left while the server still thinks they are here? It sends no push then.
    private serverHoldsPush: (graceMs?: number) => boolean = () => false;
    // Asks whether the other half of a linked browser and Mac app shows a card; null: not linked.
    private otherHalf: ((question: ElsewhereQuestion) => Promise<boolean>) | null = null;
    // Resolves the current user's IANA zone for the recurring-schedule branch
    // of the pause predicate. The manager is a context-free singleton, so the
    // React layer sets this to `resolveDisplayZone(myself, true)`; until then
    // the default keeps the schedule evaluating in UTC (the one-shot
    // `snoozeUntil` is zone-independent and works regardless).
    private zoneProvider: () => string = () => "UTC";

    constructor(opts: ManagerOptions) {
        this.currentUserId = opts.currentUserId;
        this.dedupeWindowMs = opts.dedupeWindowMs ?? DEFAULT_DEDUPE_MS;
        this.onPreferencesChange = opts.onPreferencesChange;
        this.onOpenIntent = opts.onOpenIntent;
        this.prefs = { ...DEFAULT_NOTIFICATION_PREFERENCE };
    }

    setCurrentUserId(userId: string | null) {
        this.currentUserId = userId;
    }

    setOnPreferencesChange(cb: (patch: Partial<NotificationPreference>) => void) {
        this.onPreferencesChange = cb;
    }

    setOnOpenIntent(cb: ((intent: NotificationIntent) => void) | undefined) {
        this.onOpenIntent = cb;
    }

    /** Whether this browser is registered for Web Push; `null`: not known. */
    setPushActive(value: boolean | null) {
        this.pushActive = value;
    }

    /** See `PresenceReporter.serverHoldsPush`. */
    setServerHoldsPush(held: (graceMs?: number) => boolean) {
        this.serverHoldsPush = held;
    }

    setOtherHalf(ask: ((question: ElsewhereQuestion) => Promise<boolean>) | null) {
        this.otherHalf = ask;
    }

    /** The React layer supplies the current user's resolved IANA zone (via
     *  `resolveDisplayZone(myself, true)`) so the recurring-schedule branch
     *  fires in the same zone the profile card shows. */
    setZoneProvider(provider: () => string) {
        this.zoneProvider = provider;
    }

    /** Set (or clear, with `null`) the one-shot pause expiry — an absolute
     *  ISO instant. Commits like any other pref (debounced PUT upstream); a
     *  `null` clears it, which `toWire` sends explicitly. */
    setSnoozeUntil(value: string | null) {
        this.commitPatch({ snoozeUntil: value });
    }

    /** Set (or clear, with `null`) the recurring daily quiet window. */
    setSnoozeSchedule(value: SnoozeSchedule | null) {
        this.commitPatch({ snoozeSchedule: value });
    }

    /** Whether notifications are paused right now — the one-shot expiry OR an
     *  active recurring window, evaluated in the provided zone. Lazy (read at
     *  `notify()` time) so a lapsed pause needs no timer to take effect. */
    private isSnoozedNow(): boolean {
        return isSnoozedNow(
            this.prefs.snoozeUntil,
            this.prefs.snoozeSchedule,
            this.zoneProvider()
        );
    }

    /** Public read of the live paused state — the same lazy evaluation the
     *  `notify()` gate uses. Consumed by the self-echo reconciler to decide
     *  whether an echoed `isNotificationsPaused` diverges from local truth. */
    getIsSnoozedNow(): boolean {
        return this.isSnoozedNow();
    }

    // Replace the full prefs blob (e.g. after the initial backend GET).
    // Does NOT trigger the onPreferencesChange callback.
    hydratePreferences(prefs: NotificationPreference) {
        this.prefs = {
            ...prefs,
            categorySettings: { ...prefs.categorySettings },
            mutedChats: [...prefs.mutedChats],
            mutedTargets: [...prefs.mutedTargets],
            // `snoozeUntil` (string|null) and `snoozeSchedule` (object|null)
            // ride the spread; the schedule object is copied so a later
            // in-place edit of `prefs` can't mutate the manager's copy.
            snoozeSchedule: prefs.snoozeSchedule ? { ...prefs.snoozeSchedule } : null,
        };
        this.notifyPrefListeners();
    }

    getPreferences(): NotificationPreference {
        return this.prefs;
    }

    subscribePreferences(listener: PreferenceListener): () => void {
        this.prefListeners.add(listener);
        return () => this.prefListeners.delete(listener);
    }

    subscribeToasts(listener: ToastListener): () => void {
        this.toastListeners.add(listener);
        return () => this.toastListeners.delete(listener);
    }

    setActiveSurface(surface: ActiveSurface | null) {
        this.activeSurface = surface;
        this.dropSeen();
    }

    private notifyPrefListeners() {
        const snapshot = this.prefs;
        this.prefListeners.forEach((l) => l(snapshot));
    }

    private commitPatch(patch: Partial<NotificationPreference>) {
        this.prefs = { ...this.prefs, ...patch };
        this.notifyPrefListeners();
        this.onPreferencesChange?.(patch);
    }

    setMasterEnabled(value: boolean) {
        this.commitPatch({ masterEnabled: value });
    }

    /** Independent EMAIL-channel master (backend `email_enabled`). */
    setEmailEnabled(value: boolean) {
        this.commitPatch({ emailEnabled: value });
    }

    /**
     * Set an EMAIL per-category override. `serverKey` is the SERVER's
     * fine-category vocabulary, stored as `email:<serverKey>` in the same
     * full-map-replaced `categorySettings` blob (see `emailCategories.ts`
     * for why the client registry's keys are the wrong ones here).
     */
    setEmailCategoryEnabled(serverKey: string, value: boolean) {
        const next = { ...this.prefs.categorySettings, [`email:${serverKey}`]: value };
        this.commitPatch({ categorySettings: next });
    }

    /**
     * Set a coarse *group* master (writes the legacy boolean column). When
     * off it hard-gates every sub-category in the group regardless of
     * `categorySettings`.
     */
    setGroupEnabled(group: CoarseGroup, value: boolean) {
        const field = COARSE_FIELD[group];
        // A group without a column is one category: its own switch.
        if (field) this.commitPatch({ [field]: value } as Partial<NotificationPreference>);
        else this.setSubCategoryEnabled(group as NotificationCategory, value);
    }

    /**
     * Set a fine sub-category override. Always commits the FULL
     * `categorySettings` map (the backend JSON field is replaced wholesale,
     * not merged) — never send a single-key delta.
     */
    setSubCategoryEnabled(category: NotificationCategory, value: boolean) {
        const next = { ...this.prefs.categorySettings, [category]: value };
        this.commitPatch({ categorySettings: next });
    }

    /**
     * Resolve whether a fine category notifies. The order encodes the
     * backward-compat hard-gate:
     *   masterEnabled && coarseGroupOn && (categorySettings[key] ?? default)
     * — an old client that turned a group off still suppresses every
     * sub-category under it.
     */
    isCategoryEnabled(category: NotificationCategory): boolean {
        const entry = CATEGORY_BY_KEY[category];
        if (!entry) return false;
        if (!this.prefs.masterEnabled) return false;
        const field = COARSE_FIELD[entry.group];
        if (field && !this.prefs[field]) return false;
        return this.prefs.categorySettings[category] ?? entry.defaultEnabled;
    }

    isMuted(chatType: number, chatId: string): boolean {
        return this.prefs.mutedChats.some((m) => m.chatType === chatType && m.chatId === chatId);
    }

    /**
     * Add a chat to the muted list. `chatName` is optional and only used
     * for display in the settings panel — leaving it undefined is harmless
     * (the panel falls back to `chatId`), but supplying it gives the user
     * something readable next time they open settings.
     */
    mute(chatType: number, chatId: string, chatName?: string) {
        if (this.isMuted(chatType, chatId)) return;
        const ref: MutedChatRef = chatName ? { chatType, chatId, chatName } : { chatType, chatId };
        const next: MutedChatRef[] = [...this.prefs.mutedChats, ref];
        this.commitPatch({ mutedChats: next });
    }

    unmute(chatType: number, chatId: string) {
        if (!this.isMuted(chatType, chatId)) return;
        const next = this.prefs.mutedChats.filter(
            (m) => !(m.chatType === chatType && m.chatId === chatId)
        );
        this.commitPatch({ mutedChats: next });
    }

    // ----- Per-object mute targets (thread / task / note) -----------------
    //
    // Identity is `isSameTarget` — `(targetType, targetId)`, and `noteType`
    // as well for notes. `categories` is a mutable scope attribute, NOT part
    // of identity: re-muting the same object with a different scope upserts
    // (replaces) the existing entry.
    //
    // Note callers must pass `noteType` (1 personal / 2 task / 3 chat); a
    // note entry without it mutes nothing on either side.

    isTargetMutedByKey(
        targetType: MutedTargetType,
        targetId: string | number,
        noteType?: number
    ): boolean {
        const id = String(targetId);
        return this.prefs.mutedTargets.some((t) => isSameTarget(t, targetType, id, noteType));
    }

    /**
     * Add (or replace, by `isSameTarget`) a per-object mute. `targetId` is
     * normalized to a string so stored and compared forms always match.
     */
    muteTarget(entry: MutedTargetInput) {
        const targetId = String(entry.targetId);
        const next = this.prefs.mutedTargets.filter(
            (t) =>
                !isSameTarget(t, entry.targetType, targetId, entry.noteType) &&
                // Also sweeps a pre-`noteType` note entry for the same id.
                // Those can no longer mute anything, so leaving one behind
                // would show a permanent dead row in the muted-items list
                // right next to the live entry replacing it.
                !(
                    entry.targetType === "note" &&
                    t.targetType === "note" &&
                    t.targetId === targetId &&
                    t.noteType === undefined
                )
        );
        next.push({ ...entry, targetId } satisfies MutedTargetRef);
        this.commitPatch({ mutedTargets: next });
    }

    unmuteTarget(targetType: MutedTargetType, targetId: string | number, noteType?: number) {
        const id = String(targetId);
        if (!this.isTargetMutedByKey(targetType, id, noteType)) return;
        const next = this.prefs.mutedTargets.filter(
            (t) => !isSameTarget(t, targetType, id, noteType)
        );
        this.commitPatch({ mutedTargets: next });
    }

    /**
     * True when any `mutedTargets` entry matches this intent. Matches
     * per-object using the EXPLICIT source fields (threadId / taskId /
     * noteId) — never the overloaded `chatId` — and honors the optional
     * per-entry `categories` scope.
     */
    private isTargetMuted(intent: NotificationIntent): boolean {
        const src = intent.source;
        if (!src) return false;
        return this.prefs.mutedTargets.some((t) => {
            // Category scope: when set, only mute intents in those categories.
            if (t.categories && t.categories.length > 0) {
                if (!t.categories.includes(intent.category)) return false;
            }
            switch (t.targetType) {
                case "chat":
                    return (
                        src.chatType !== undefined &&
                        t.chatType !== undefined &&
                        src.chatType === t.chatType &&
                        src.chatId === t.targetId
                    );
                case "thread":
                    if (src.threadId === undefined) return false;
                    if (String(src.threadId) !== t.targetId) return false;
                    if (t.chatType !== undefined && src.chatType !== t.chatType) return false;
                    return true;
                case "task":
                    return src.taskId !== undefined && String(src.taskId) === t.targetId;
                case "note":
                    if (src.noteId === undefined) return false;
                    if (String(src.noteId) !== t.targetId) return false;
                    // `noteType` is REQUIRED to match, not optional scope like
                    // `chatType` above: personal/task/chat notes have separate
                    // primary keys, so muting on a bare id would silence two
                    // notes the user never muted. An entry without it mutes
                    // nothing — the same fail-open the server takes in
                    // `_target_matches`, and the right direction to err, since
                    // an extra toast is visible and a wrong silence is not.
                    return (
                        t.noteType !== undefined &&
                        t.noteType === NOTE_TYPE_BY_SURFACE[src.surfaceType ?? 0]
                    );
                default:
                    return false;
            }
        });
    }

    private pruneSeen() {
        const now = Date.now();
        for (const [id, seenAt] of this.seenIds.entries()) {
            if (now - seenAt > this.dedupeWindowMs) {
                this.seenIds.delete(id);
            }
        }
    }

    /**
     * Decide what to do with a translated intent. Order of checks:
     *   1. self-origin       -> ignored-self
     *      blocked person    -> ignored-blocked
     *   2. paused (snooze)   -> ignored-paused
     *   3. master / cat      -> ignored-disabled
     *   4. muted chat/target -> ignored-muted
     *   5. dedupe            -> ignored-duplicate
     *   6. active surface    -> ignored-active-surface (only when in use)
     *   7. another window    -> ignored-other-window (that one shows it)
     *   8. dispatch          -> toast (in use), else a card: the push's or the page's
     *
     * One event, one card (MIP-3654): this is the one place that decides who raises it.
     *
     * The dedupe id is CLAIMED at 8, not at 5: a check that means "not now"
     * rather than "not this" must not spend the slot.
     */
    notify(intent: NotificationIntent): NotificationDispatch {
        if (intent.senderId && intent.senderId === this.currentUserId) {
            return "ignored-self";
        }
        this.noteHeardEvent(intent);

        const silent = this.whySilent(intent);
        if (silent) return silent;

        this.pruneSeen();
        if (this.seenIds.has(intent.id)) {
            return "ignored-duplicate";
        }

        // The server handed it to the app before the page heard of it.
        const event = eventOf(intent);
        const handedAt = event && this.seenIds.get(`handed:${event}`);
        if (handedAt && handedAt >= (intent.since ?? 0)) return "ignored-duplicate";

        const inUse = isWindowInUse();
        if (inUse && (matchesActiveSurface(intent, this.activeSurface) || intent.isOnScreen?.())) {
            return "ignored-active-surface";
        }
        // A finished AI answer is known only to the window that asked, so it speaks for itself.
        const onlyHere = intent.category === "agent_run_done";
        if (!inUse && !onlyHere && isAnotherWindowInUse()) return "ignored-other-window";

        // Claimed only once the intent is actually going to be shown — for the
        // same reason pause sits above the dedupe check. An active-surface drop
        // means "you are already looking at this", which stops being true the
        // moment the user navigates away; burning the id here would swallow the
        // re-delivery that should then notify. Intent ids are content-derived
        // and stable (`activity:<cat>:<id>`, `chat:<type>:<chat>:<msg>`), so a
        // spent slot is silence for the whole dedupe window, not a near-miss.
        this.seenIds.set(intent.id, Date.now());
        if (event) this.seenIds.set(`heard:${event}`, Date.now());

        if (inUse) return this.toast(intent);
        const pushed = this.isPushExpected(intent);
        // The page hears every reply in every chat; whether this person is in the thread comes a
        // moment later (`isForThisPerson`).
        const isReply = intent.category === "thread_replies" && !!intent.messageId;
        // The app leaves it to its browser until the server knows that the browser was left.
        const justLeft = !isDesktopApp() && this.serverHoldsPush(LINKED_GRACE_MS);
        if (!pushed && !isReply) {
            if (!this.otherHalf) return this.raiseCard(intent);
            void this.raiseUnlessElsewhere(intent, justLeft);
            return "waiting";
        }
        void this.raiseUnlessShown(intent, pushed ? PUSH_WAIT_MS : ACTIVITY_WAIT_MS, justLeft);
        return pushed ? "ignored-push-owned" : "waiting";
    }

    /** Did the person ask not to be told about this (now)? */
    private whySilent(intent: NotificationIntent): NotificationDispatch | null {
        // A live message goes to the whole room, so this device leaves out the people its reader
        // blocks (MIP-3631). The server does the same for push and email.
        if (intent.senderId && isBlockedPerson(intent.senderId)) {
            return "ignored-blocked";
        }

        // Slack-style pause: a one-shot expiry or an active recurring window
        // silences EVERYTHING. Placed high — above category/mute/dedupe — so a
        // pause is a clean top-level short-circuit that never entangles with
        // per-category logic, and so it can't consume the dedupe slot (a
        // message dropped for pause must still notify if it re-fires after the
        // pause lapses). Mirrors the server gates (`should_push`/`should_email`).
        if (this.isSnoozedNow()) {
            return "ignored-paused";
        }

        // `masterEnabled` is folded into `isCategoryEnabled` (checked once).
        if (!this.isCategoryEnabled(intent.category)) {
            return "ignored-disabled";
        }

        // Coarse "whole chat" mute.
        if (
            intent.source?.chatType !== undefined &&
            intent.source?.chatId !== undefined &&
            this.isMuted(intent.source.chatType, intent.source.chatId)
        ) {
            return "ignored-muted";
        }

        // Fine per-object mute (thread / task / note), optionally
        // category-scoped. Either mute matching is sufficient -> muted.
        if (this.isTargetMuted(intent)) {
            return "ignored-muted";
        }
        return null;
    }

    /** Will the server's push show the card? The desktop app gets none, and neither does a browser
     *  that could not register, nor a device the server still believes to be in use. */
    private isPushExpected(intent: NotificationIntent): boolean {
        if (isDesktopApp() || SERVER_PUSH_CATEGORY[intent.category] === null) return false;
        if (!isPushCapable() || this.pushActive === false) return false;
        return PUSHED_WHILE_IN_USE.has(intent.category) || !this.serverHoldsPush();
    }

    /** The push shows the card. If none arrived in a few seconds, the page does: a subscription can
     *  be dead without the browser knowing, and the server has reasons not to send that the page
     *  cannot see (a short AI answer, a beat that crossed the event). */
    private async raiseUnlessShown(
        intent: NotificationIntent,
        ms: number,
        justLeft: boolean
    ): Promise<void> {
        const { id: tag, pushKey, messageId, category } = intent;
        const wasOpen = matchesActiveSurface(intent, this.activeSurface);
        this.waiting.set(tag, intent);
        const shown = await waitForCard({ tag, pushKey, messageId }, ms);
        this.dropSeen();
        const stillNews = this.waiting.delete(tag);
        if (shown || !stillNews || this.whySilent(intent)) return;
        if (category !== "agent_run_done" && isAnotherWindowInUse()) return;
        if (!wasOpen && !this.isForThisPerson(intent)) return;
        if (isWindowInUse()) this.toast(intent);
        else await this.raiseUnlessElsewhere(intent, justLeft);
    }

    /** The Mac app and a browser linked to it (MIP-3655): the other one may take care of it. */
    private async raiseUnlessElsewhere(
        intent: NotificationIntent,
        justLeft: boolean
    ): Promise<void> {
        const answerReady = intent.category === "agent_run_done";
        // An answer that was asked for in the app is known to nobody else.
        if (this.otherHalf && !(answerReady && isDesktopApp())) {
            this.waiting.set(intent.id, intent);
            const elsewhere = await this.otherHalf(
                answerReady ? { tag: intent.id } : { justLeft }
            );
            // The person may have come back, and seen it, while the server answered.
            this.dropSeen();
            const stillNews = this.waiting.delete(intent.id);
            if (elsewhere || !stillNews || this.whySilent(intent)) return;
        }
        if (isWindowInUse()) this.toast(intent);
        else this.raiseCard(intent);
    }

    /** A card the server handed to the app: what a browser would get as a push. The page may have
     *  raised it already, for an event it heard itself, or hear of it afterwards. */
    async showHanded(card: HandedCard): Promise<void> {
        const intent: NotificationIntent = {
            // One card per message, as for those the page raises itself.
            id: card.messageId ? `${card.tag}:${card.messageId}` : card.tag,
            category: card.tag.startsWith("agent_run_done:") ? "agent_run_done" : "inbox",
            title: card.title,
            body: card.body,
            icon: card.icon ?? undefined,
            onOpen: () => openAppUrl(card.url),
        };
        // As in `eventOf`: the tag ends with the id of the activity, or names only the chat.
        const event = card.messageId ?? card.tag.slice(card.tag.indexOf(":") + 1);
        const isKnown = () =>
            this.seenIds.has(`handed:${event}`) ||
            this.seenIds.has(`heard:${event}`) ||
            (!card.messageId && this.seenIds.has(card.tag));
        this.pruneSeen();
        if (isKnown()) return;
        if (!isWindowInUse() && ((await this.otherHalf?.({})) || isKnown())) return;
        if (isWindowInUse()) {
            // Only an answer asked for in the browser is news here: the rest is in the lists.
            if (intent.category === "agent_run_done") this.toast(intent);
            return;
        }
        this.seenIds.set(`handed:${event}`, Date.now());
        // An Inbox item and an AI answer have the same id when the page raises them.
        this.seenIds.set(intent.id, Date.now());
        this.raiseCard(intent);
    }

    private noteHeardEvent(intent: NotificationIntent): void {
        for (const key of [intent.id, eventOf(intent)]) {
            if (key) this.heard.add(key);
        }
        while (this.heard.size > HEARD_MAX) {
            this.heard.delete(this.heard.values().next().value!);
        }
    }

    private hasHeard(intent: NotificationIntent): boolean {
        const event = eventOf(intent);
        return this.heard.has(intent.id) || (!!event && this.heard.has(event));
    }

    /** What the page did not hear, because the computer slept or was offline (MIP-3690): one card
     *  for each chat or page, or one for all of them when they are many. None in an app that is in
     *  use, where it can be seen, nor with a linked browser, which gets what it missed as pushes. */
    catchUp(missed: MissedEvent[], summary: (places: number) => NotificationIntent): void {
        if (isWindowInUse() || isAnotherWindowInUse() || this.otherHalf) return;
        const places = new Map<string, MissedEvent>();
        for (const event of missed) {
            if (this.hasHeard(event.intent) || this.whySilent(event.intent)) continue;
            this.noteHeardEvent(event.intent);
            const best = places.get(event.place);
            const beats =
                !best ||
                event.rank > best.rank ||
                (event.rank === best.rank && event.at > best.at);
            if (beats) places.set(event.place, event);
        }
        if (places.size > CATCH_UP_CARDS) {
            this.raiseCard(summary(places.size));
            return;
        }
        const oldestFirst = [...places.values()].sort((a, b) => a.at - b.at);
        for (const { intent } of oldestFirst) this.raiseCard(intent);
    }

    /** The server tells the people in a thread about a reply (it files an activity for each), and,
     *  when it was also sent to the chat, everyone else there as a chat message. */
    private isForThisPerson({ category, messageId, pushKey }: NotificationIntent): boolean {
        if (category !== "thread_replies" || !messageId || hasActivity(messageId)) return true;
        return !!pushKey && this.isCategoryEnabled("chats");
    }

    /** The window is in use (again), or shows something else: what is on screen now needs no card
     *  any more. */
    dropSeen(): void {
        if (!isWindowInUse()) return;
        for (const [id, intent] of this.waiting) {
            if (matchesActiveSurface(intent, this.activeSurface) || intent.isOnScreen?.()) {
                this.waiting.delete(id);
            }
        }
    }

    private toast(intent: NotificationIntent): NotificationDispatch {
        this.toastListeners.forEach((l) => l(intent));
        return "toast";
    }

    /** No card is possible. A window that is at least visible can still say it, unless it shows the
     *  very conversation. */
    private withoutCard(intent: NotificationIntent): NotificationDispatch {
        if (document.visibilityState === "hidden") return "ignored-permission";
        if (matchesActiveSurface(intent, this.activeSurface)) return "ignored-active-surface";
        return this.toast(intent);
    }

    /** Raise the page's own card. It goes away by itself and stays in the computer's list: nothing
     *  here closes it on a timer. A click works while the page lives. */
    private raiseCard(intent: NotificationIntent): NotificationDispatch {
        if (!isNotificationsApiSupported() || Notification.permission !== "granted") {
            return this.withoutCard(intent);
        }
        // Another hidden Genos tab was faster.
        if (wasCardJustShown(intent.id)) return "ignored-duplicate";
        const open = () => {
            if (typeof window !== "undefined") {
                window.focus();
                // A page cannot show the desktop app's hidden window by itself.
                window.genosDesktop?.showWindow?.();
            }
            this.onOpenIntent?.(intent);
        };
        const options = { body: intent.body, icon: intent.icon, tag: intent.cardTag ?? intent.id };
        try {
            if (window.genosDesktop?.notify) {
                // The desktop app raises it, with the sound the person chose there.
                window.genosDesktop.notify({ title: intent.title, ...options }, open);
            } else {
                const n = new Notification(intent.title, options);
                n.onclick = () => {
                    open();
                    n.close();
                };
            }
        } catch (err) {
            console.warn("[notifications] failed to show browser notification", err);
            return this.withoutCard(intent);
        }
        pageCardShown(intent.id);
        // Raised in the desktop app, either way: a browser may show it too.
        if (isDesktopApp() && this.currentUserId) markBrowserNotifyHintDue(this.currentUserId);
        return "browser";
    }
}
