/**
 * Socket router for the unified `/v3` namespace.
 *
 * Replaces the legacy 691-line `hooks/common/handlers/message-handlers.ts`
 * with a one-event-per-line demux that delegates to `channelService`.
 *
 * Pattern: every server-emitted event from `socketio_events_v3/` lands
 * in exactly one `socket.on(...)` registration here. The handler body is
 * one line — call the matching `channelService.handle*` method. All the
 * IDB writes, dedup logic, and side effects live in the service, not
 * in this router.
 *
 * This file's job is just to wire event names to service methods. Per
 * the plan, demuxing by socket-native event name (not by a string
 * field on a JSON payload) is what eliminates the per-chat-type `if`
 * chains the legacy code accumulated.
 */

import type { Socket } from "socket.io-client";

import { handleV3ActivitiesRead } from "../../features/chat/services/handleV3ActivitiesRead";
import { handleV3Activity } from "../../features/chat/services/handleV3Activity";
import { handleV3TodoChanged } from "../../features/chat/services/handleV3Todo";
import {
    installTaskCardSignals,
    noteCardMessageUpdated,
} from "../../features/chat/taskCards/installTaskCardSignals";
import {
    noteHuddle,
    noteHuddleEnded,
    noteHuddleStarted,
    noteRung,
} from "../../features/huddle/liveHuddles";
import { noteDismissed } from "../../features/huddle/ringing";
import type { LiveHuddle } from "../../features/huddle/types";
import { requestInboxResync, tellTeamInboxChanged } from "../../features/inbox/inboxResyncEvent";
import { noteBlocksChanged } from "../../features/safety/blockStore";
import { appCardArrived, type HandedCard } from "../../services/notifications/linkedApp";
import type {
    Channel,
    ChannelKind,
    ChannelMember,
    DeltaEnvelope,
    Flag,
    Message,
    MessageReaction,
    MessagesDeltaData,
    Pin,
    ReadAdvancedPayload,
} from "../../types/channel";
import { cancelChannelAppeared, handleChannelAppeared } from "./channelAppeared";
import { channelService } from "./channelService";
import { handleMembershipRemoved, type MembershipRemovedNotice } from "./membershipRemoved";

export const V3_NAMESPACE = "/v3";

/**
 * Wire every `/v3` server event into the channel service. Call once
 * after the socket is constructed and before connecting; new events
 * land at the service the moment the socket connects.
 *
 * Returns a teardown function that unregisters every handler. Call
 * on logout / socket teardown to avoid leaks.
 */
export function registerSocketRouter(socket: Socket): () => void {
    const offs: Array<() => void> = [];

    function on<TPayload>(event: string, fn: (data: TPayload) => void) {
        socket.on(event, fn);
        offs.push(() => socket.off(event, fn));
    }

    on<Message>("message.created", (m) => {
        channelService.handleMessageCreated(m);
        // A new task in a milestone moves that milestone's progress.
        noteCardMessageUpdated(m);
        // Live notification fan-out. Fires ONLY for events arriving on
        // the live socket — not for REST hydration or resync batches,
        // which use channelService.handleMessageCreated directly. This
        // matches the legacy notification trigger point (a single
        // socket "message" event). `setupWebSocketHandlers` listens
        // for `v3:message:created` and builds chat / thread intents
        // through the existing notification router.
        window.dispatchEvent(new CustomEvent("v3:message:created", { detail: { message: m } }));
    });
    on<Message>("message.updated", (m) => {
        channelService.handleMessageUpdated(m);
        noteCardMessageUpdated(m);
    });
    offs.push(installTaskCardSignals());
    // Narrow reply-count delta from a thread reply create/delete. Distinct
    // from `message.updated` (the genuine body edit) on purpose: this
    // merges only `replyCount` so a parent's stale body can't ride along
    // and clobber a concurrent edit.
    on<{ id: string; channelId: string; channelKind: ChannelKind; replyCount: number }>(
        "message.reply_count_changed",
        (e) => channelService.handleReplyCountChanged(e)
    );
    on<{ id: string; channelId: string; channelKind: ChannelKind }>("message.deleted", (e) => {
        // It was the chat's preview line: re-read the list for the message before it, coalesced
        // with any other notice (MIP-3537).
        if (channelService.handleMessageDeleted(e)) {
            handleChannelAppeared({ teamId: "", channelId: e.channelId, kind: e.channelKind });
        }
    });

    // Messages of one chat removed by the server itself (ids only): blank those rows now.
    on<{ channelId: string; channelKind: ChannelKind; messageIds: string[] }>(
        "messages.deleted",
        (e) => {
            if (channelService.handleMessagesDeleted(e)) {
                handleChannelAppeared({ teamId: "", channelId: e.channelId, kind: e.channelKind });
            }
        }
    );

    on<{
        messageId: string;
        channelId: string;
        channelKind: ChannelKind;
        reaction: MessageReaction;
    }>("reaction.added", (e) => channelService.handleReactionAdded(e));
    on<{
        messageId: string;
        channelId: string;
        channelKind: ChannelKind;
        userId: string;
        emoji: string;
    }>("reaction.removed", (e) => channelService.handleReactionRemoved(e));

    // Messages pinned for everyone (MIP-2487): ids only, so the list is read again.
    on<{ channelId: string }>("message_pin.added", (e) =>
        channelService.handleMessagePinChanged(e.channelId)
    );
    on<{ channelId: string }>("message_pin.removed", (e) =>
        channelService.handleMessagePinChanged(e.channelId)
    );

    on<ReadAdvancedPayload>("read.advanced", ({ readActivityIds, ...cursor }) => {
        // Advance the cursor (drives the unread badge). `readActivityIds`
        // is peeled off first so the transient clear list never lands on
        // the persisted `ReadCursor`.
        channelService.handleReadAdvanced(cursor);
        // Sidebar activity auto-clear: the server marked these activities
        // read as the cursor swept past their message. Flip them in IDB +
        // refresh the sidebar. Fire-and-forget — failures are non-fatal
        // (the next activity history load reconciles). Mirrors the
        // `message.created` → `v3:message:created` bus above.
        if (readActivityIds && readActivityIds.length > 0) {
            void handleV3ActivitiesRead(readActivityIds);
        }
    });

    on<Channel>("channel.created", (c) => {
        channelService.handleChannelCreated(c);
        // The announce carries no latest message, so a reopened hidden chat (which has history)
        // would show a row without its preview (MIP-1999). Re-read the list, coalesced with any
        // other notice; the list rows carry `latestMessage`.
        if (!c.latestMessage) {
            handleChannelAppeared({ teamId: c.teamId ?? "", channelId: c.id, kind: c.kind });
        }
    });
    on<Channel>("channel.updated", (c) => channelService.handleChannelUpdated(c));
    on<{
        channelId: string;
        channelKind: ChannelKind;
        member: ChannelMember;
    }>("channel.member_added", (e) => channelService.handleChannelMemberAdded(e));
    on<{
        channelId: string;
        channelKind: ChannelKind;
        userId: string;
    }>("channel.member_removed", (e) => channelService.handleChannelMemberRemoved(e));
    // Removed from a team / project / chat by its owner or an editor (MIP-1371): the server
    // has already taken this socket out of those rooms; this updates the app's own state.
    // Huddles (MIP-3532): each event names everybody who is in it now.
    on<LiveHuddle>("huddle.started", noteHuddleStarted);
    on<LiveHuddle>("huddle.updated", noteHuddle);
    on<LiveHuddle>("huddle.ended", noteHuddleEnded);
    on<{ huddleId: string }>("huddle.dismissed", ({ huddleId }) => noteDismissed([huddleId]));
    on("huddle.ring", noteRung);
    on<MembershipRemovedNotice>("membership.removed", (n) => handleMembershipRemoved(n));
    // The mirror of the removal above (MIP-1719): a chat became visible to this person with no
    // `channel.created` (a restored group, a group made over REST). The notice names no chat
    // content; the app re-reads its chat list, coalescing a burst into one read.
    on<unknown>("channel.appeared", (n) => handleChannelAppeared(n));
    offs.push(cancelChannelAppeared);

    on<{
        // The connect-time auto-replay (connect_handlers.py) pushes ONE
        // channel per `resync.batch` event as {channel_id, envelope}.
        // `applyResyncBatch` normalizes this single-channel shape and the
        // batched {channels:[...]} shape the explicit `resync` ack uses.
        channel_id: string;
        envelope: DeltaEnvelope<MessagesDeltaData & { thread_messages?: Message[] }>;
    }>("resync.batch", (b) => {
        // Fire-and-forget: applyResyncBatch is async (checkpoint writes
        // hit IDB), but the synchronous prefix already lands every
        // upsert into the in-memory store, so subscribers see the
        // updated messages immediately. The trailing IDB writes catch
        // up in the next microtask.
        void channelService.applyResyncBatch(b);
    });

    // Pin / Flag broadcasts arrive on the `user:<userId>` room so every
    // tab the same user has open stays in sync. Self-emitted events
    // come back through here too — the service's _upsert* helpers
    // reconcile the optimistic placeholder against the server-issued
    // row via the secondary index, so re-receiving our own emit is a
    // no-op except for replacing the placeholder id.
    on<{ pin: Pin }>("pin.added", (e) => channelService.handlePinAdded(e.pin));
    on<{ channelId: string }>("pin.removed", (e) => channelService.handlePinRemoved(e.channelId));
    on<{ flag: Flag }>("flag.added", (e) => channelService.handleFlagAdded(e.flag));
    on<{ messageId: string }>("flag.removed", (e) =>
        channelService.handleFlagRemoved(e.messageId)
    );
    on<{ flag: Flag }>("flag.completed", (e) => channelService.handleFlagCompleted(e.flag));
    on<{ flag: Flag }>("flag.uncompleted", (e) => channelService.handleFlagUncompleted(e.flag));

    // Activity-feed live push. The v3 message and reaction handlers
    // emit `activity.created` to each recipient's `user:{id}` room
    // alongside the per-channel broadcasts; landing here means a
    // sidebar entry needs to materialise for the current user without
    // a refresh. Fire-and-forget — failures are non-fatal (the next
    // `loadActivityHistory` call reconciles).
    on<Record<string, unknown>>("activity.created", (a) => {
        void handleV3Activity(a);
    });

    // Marked done, or not done, on one of the member's devices (MIP-3926). Ids and the flag only.
    on<{ activityIds?: string[]; isRead?: boolean }>("activity.read_changed", (e) => {
        if (Array.isArray(e.activityIds) && typeof e.isRead === "boolean") {
            void handleV3ActivitiesRead(e.activityIds, e.isRead);
        }
    });

    // The member's Inbox changed on the server with no browser to relay it (a digest, reminder
    // or report filed by a cron, an approved agent write) or on another device (a read flag).
    // The event carries no row: run the checkpointed delta sync the Sync button runs, which
    // coalesces with any sync already in flight. Fire-and-forget; the next refocus or reload
    // reconciles if this one is missed (MIP-1627).
    // It names the team: for another one than the open one, `useOtherTeamInbox` looks there.
    on<{ teamId?: string | null }>("inbox.changed", (e) => {
        void requestInboxResync("server");
        if (e?.teamId) tellTeamInboxChanged(e.teamId);
    });

    // A notification handed to the Mac app in place of a push to the browser linked to it
    // (MIP-3655). Nobody listens for it in a browser.
    on<HandedCard>("app.card", appCardArrived);

    // The member blocked or unblocked somebody, maybe on another device (MIP-3631). It names
    // nobody and goes only to their own `user:{id}` room.
    on("blocks.changed", () => noteBlocksChanged());

    // The member's to-dos changed with no handler of this app's to announce it (MIP-1626: MCP,
    // the in-app agent, another client). Facts only, `{teamId}`; the To-do page re-reads its
    // own list. Sent to the owner's `user:{id}` room, so only they hear it.
    on<{ teamId?: string | null }>("todo.changed", (e) => handleV3TodoChanged(e));

    // A per-channel resync replay failed server-side during connect
    // (connect_handlers emits this). Without handling it the channel
    // stays silently stale until the user happens to open it — so fall
    // back to a REST delta sync to self-heal.
    on<{ channel_id: string; error: string }>("resync.error", (e) => {
        console.warn("[v3 socketRouter] resync.error — falling back to REST sync", e);
        if (e?.channel_id) void channelService.syncChannel(e.channel_id);
    });

    return () => {
        offs.forEach((off) => off());
    };
}
