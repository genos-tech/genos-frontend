/**
 * `ThreadPanelV3` — side panel that renders one thread.
 *
 * Consumed by `V3ChatShell` when the route includes a `:rootMessageId`.
 * Reads the root + replies via `useChannelThread` (which subscribes to
 * the same `channelService` store as the main pane), exposes a
 * composer that sends replies with `parentId === rootMessageId`.
 *
 * Intentionally not styled to match the production thread surface yet —
 * proof-of-life only.
 */

import { useMemo, useRef, useSyncExternalStore } from "react";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { DataState } from "../../../components/ui/feedback/DataState";
import { EmptyState } from "../../../components/ui/feedback/EmptyState";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { useTranslation } from "../../../i18n";
import { channelService, ChannelServiceError } from "../../../services/channel/channelService";
import { rem } from "../../../theme/tokens";
import { useAttachmentDraft } from "../hooks/useAttachmentDraft";
import { useBoxState } from "../hooks/useBoxState";
import { useChannelThread } from "../hooks/useChannelThread";
import { candidatesFromMessages, useMentionDraft } from "../hooks/useMentionDraft";
import { MessageAttachments, type ImportableAttachment } from "./MessageAttachments";
import { MessageBody } from "./MessageBody";
import { PendingAttachmentStrip } from "./PendingAttachmentStrip";

interface ThreadPanelV3Props {
    channelId: string;
    rootMessageId: string;
    onClose: () => void;
    /** Optional: enables "Import as note" on markdown/text attachments. */
    onImportAsNote?: (attachment: ImportableAttachment) => void;
}

/** One panel per thread: nothing on it carries over to the next (MIP-3774). */
export function ThreadPanelV3(props: ThreadPanelV3Props) {
    return <ThreadPanel key={`${props.channelId}:${props.rootMessageId}`} {...props} />;
}

function ThreadPanel({ channelId, rootMessageId, onClose, onImportAsNote }: ThreadPanelV3Props) {
    const { t } = useTranslation();
    const { root, replies, replyInThread, isLoading, loadFailed, reload, reloading } =
        useChannelThread(channelId, rootMessageId);
    const currentUserId = typeof window === "undefined" ? null : localStorage.getItem("userId");
    // Picker candidates come from the people we've already seen in this
    // thread — root + replies. That keeps the mention scope tight to
    // the thread participants, not the whole channel.
    const candidates = useMemo(
        () => candidatesFromMessages(root ? [root, ...replies] : replies, currentUserId),
        [root, replies, currentUserId]
    );
    const boxKey = `${channelId}:${rootMessageId}`;
    const mention = useMentionDraft(candidates, `reply:${boxKey}`);
    const attachments = useAttachmentDraft(`files:${boxKey}`);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const snapshot = useSyncExternalStore(
        channelService.subscribe,
        channelService.getSnapshot,
        channelService.getSnapshot
    );
    const [busy, setBusy] = useBoxState(`sending:${boxKey}`, false);
    const [error, setError] = useBoxState<string | null>(`error:${boxKey}`, null);

    async function toggleFlag(messageId: string, isFlagged: boolean) {
        try {
            if (isFlagged) await channelService.unflagMessage(messageId);
            else await channelService.flagMessage(messageId);
        } catch (e) {
            const err = e as ChannelServiceError;
            setError(`${err.code ?? "INTERNAL"}: ${err.message ?? String(err)}`);
        }
    }

    async function send() {
        const text = mention.draft.trim();
        const hasAttachments = attachments.pending.some((p) => p.error === null);
        if (!text && !hasAttachments) return;
        setBusy(true);
        setError(null);
        try {
            const reply = await replyInThread(mention.buildBody(), { bodyText: text });
            if (reply && hasAttachments) {
                const report = await attachments.uploadAll(channelId, reply.id);
                if (report.failed.length > 0) {
                    setError(
                        `Uploaded ${report.succeeded}, ${report.failed.length} failed: ` +
                            report.failed.map((f) => f.error).join("; ")
                    );
                }
            }
            mention.reset();
            if (!hasAttachments || attachments.pending.length === 0) {
                attachments.reset();
            }
        } catch (e) {
            const err = e as ChannelServiceError;
            setError(`${err.code ?? "INTERNAL"}: ${err.message ?? String(err)}`);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div
            data-testid="thread-panel-v3"
            style={{
                display: "flex",
                flexDirection: "column",
                height: "100%",
                fontFamily: "system-ui, sans-serif",
            }}
        >
            <header
                style={{
                    padding: "8px 12px",
                    borderBottom: "1px solid #ddd",
                    background: "#fafafa",
                    fontWeight: 600,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                }}
            >
                <span>{t.chat.channel.thread.title}</span>
                <button
                    data-testid="thread-panel-v3-close"
                    style={{ fontSize: rem(12) }}
                    type="button"
                    onClick={onClose}
                >
                    {t.chat.channel.thread.close}
                </button>
            </header>

            <div
                data-testid="thread-panel-v3-body"
                style={{
                    flex: 1,
                    overflowY: "auto",
                    padding: "8px 12px",
                }}
            >
                {/* `isLoading` stays true while the root is missing, so a failed load
                    needs its own branch (MIP-1299): skeleton while loading or retrying,
                    ErrorState + Retry when the history sync failed, nothing else. */}
                {!root && (
                    <DataState
                        error={loadFailed}
                        hasData={false}
                        loading={(isLoading && !loadFailed) || reloading}
                        size="sm"
                        errorState={{
                            "data-error": "channel-thread",
                            onRetry: reload,
                            title: t.chat.channel.thread.loadFailed,
                        }}
                        skeleton={
                            <SkeletonRows
                                count={4}
                                label={t.chat.channel.thread.loading}
                                avatar
                                twoLines
                            />
                        }
                    />
                )}
                {isLoading && root && (
                    <SkeletonRows
                        count={4}
                        label={t.chat.channel.thread.loading}
                        avatar
                        twoLines
                    />
                )}
                {!isLoading && root && (
                    <>
                        <div
                            data-testid="thread-panel-v3-root"
                            style={{
                                paddingBottom: 8,
                                borderBottom: "1px solid #eee",
                                marginBottom: 8,
                            }}
                        >
                            <strong>{root.sender?.userName ?? "system"}:</strong>{" "}
                            {root.deletedAt ? (
                                t.chat.channel.thread.deleted
                            ) : (
                                <MessageBody
                                    body={root.body}
                                    bodyText={root.bodyText}
                                    currentUserId={currentUserId}
                                />
                            )}
                            {!root.deletedAt && (
                                <AppTooltip
                                    title={
                                        snapshot.flagByMessageId.has(root.id)
                                            ? t.chat.channel.thread.unflag
                                            : t.chat.channel.thread.flag
                                    }
                                >
                                    <button
                                        data-testid={`thread-panel-v3-flag-${root.id}`}
                                        type="button"
                                        style={{
                                            marginLeft: 6,
                                            background: "transparent",
                                            border: "none",
                                            cursor: "pointer",
                                            fontSize: rem(12),
                                            opacity: snapshot.flagByMessageId.has(root.id)
                                                ? 1
                                                : 0.45,
                                        }}
                                        onClick={() =>
                                            void toggleFlag(
                                                root.id,
                                                snapshot.flagByMessageId.has(root.id)
                                            )
                                        }
                                    >
                                        ⭐
                                    </button>
                                </AppTooltip>
                            )}
                            {!root.deletedAt && root.attachments.length > 0 && (
                                <MessageAttachments
                                    attachments={root.attachments}
                                    messageId={root.id}
                                    onImportAsNote={onImportAsNote}
                                />
                            )}
                        </div>
                        <ul
                            data-testid="thread-panel-v3-replies"
                            style={{ listStyle: "none", margin: 0, padding: 0 }}
                        >
                            {replies.map((r) => (
                                <li
                                    key={r.id}
                                    data-testid={`thread-panel-v3-reply-${r.id}`}
                                    style={{
                                        padding: "4px 0",
                                        opacity: r.deletedAt ? 0.4 : 1,
                                    }}
                                >
                                    <strong>{r.sender?.userName ?? "system"}:</strong>{" "}
                                    {r.deletedAt ? (
                                        t.chat.channel.thread.deleted
                                    ) : (
                                        <MessageBody
                                            body={r.body}
                                            bodyText={r.bodyText}
                                            currentUserId={currentUserId}
                                        />
                                    )}
                                    {r.editedAt && !r.deletedAt && (
                                        <span
                                            style={{
                                                marginLeft: 8,
                                                opacity: 0.5,
                                                fontSize: rem(12),
                                            }}
                                        >
                                            {t.chat.channel.thread.edited}
                                        </span>
                                    )}
                                    {!r.deletedAt && (
                                        <AppTooltip
                                            title={
                                                snapshot.flagByMessageId.has(r.id)
                                                    ? t.chat.channel.thread.unflag
                                                    : t.chat.channel.thread.flag
                                            }
                                        >
                                            <button
                                                data-testid={`thread-panel-v3-flag-${r.id}`}
                                                type="button"
                                                style={{
                                                    marginLeft: 6,
                                                    background: "transparent",
                                                    border: "none",
                                                    cursor: "pointer",
                                                    fontSize: rem(12),
                                                    opacity: snapshot.flagByMessageId.has(r.id)
                                                        ? 1
                                                        : 0.45,
                                                }}
                                                onClick={() =>
                                                    void toggleFlag(
                                                        r.id,
                                                        snapshot.flagByMessageId.has(r.id)
                                                    )
                                                }
                                            >
                                                ⭐
                                            </button>
                                        </AppTooltip>
                                    )}
                                    {!r.deletedAt && r.attachments.length > 0 && (
                                        <MessageAttachments
                                            attachments={r.attachments}
                                            messageId={r.id}
                                            onImportAsNote={onImportAsNote}
                                        />
                                    )}
                                </li>
                            ))}
                            {replies.length === 0 && (
                                <li>
                                    <DataState
                                        error={loadFailed}
                                        hasData={false}
                                        loading={reloading}
                                        size="sm"
                                        skeleton={<SkeletonRows count={3} avatar />}
                                        empty={{
                                            body: t.chat.channel.thread.noReplies,
                                            "data-empty": "channel-replies",
                                        }}
                                        errorState={{
                                            "data-error": "channel-replies",
                                            onRetry: reload,
                                            title: t.chat.channel.thread.loadFailed,
                                        }}
                                    />
                                </li>
                            )}
                        </ul>
                    </>
                )}
                {!isLoading && !root && !loadFailed && !reloading && (
                    <EmptyState
                        data-empty="channel-thread-root"
                        size="sm"
                        title={t.chat.channel.thread.rootMissing}
                    />
                )}
            </div>

            {error && (
                <div
                    role="alert"
                    style={{
                        color: "crimson",
                        padding: "4px 12px",
                        fontSize: rem(12),
                    }}
                >
                    <button
                        type="button"
                        style={{
                            appearance: "none",
                            background: "none",
                            border: 0,
                            padding: 0,
                            font: "inherit",
                            color: "inherit",
                            textAlign: "start",
                            cursor: "pointer",
                            width: "100%",
                        }}
                        onClick={() => setError(null)}
                    >
                        {error} ({t.chat.channel.thread.dismissError})
                    </button>
                </div>
            )}

            <PendingAttachmentStrip
                pending={attachments.pending}
                testIdPrefix="thread-panel-v3"
                onRemove={attachments.removeAt}
            />
            <form
                style={{
                    display: "flex",
                    gap: 8,
                    padding: "8px 12px",
                    borderTop: "1px solid #ddd",
                    position: "relative",
                }}
                onSubmit={(e) => {
                    e.preventDefault();
                    void send();
                }}
            >
                {mention.pickerOpen && (
                    <div
                        data-testid="thread-panel-v3-mention-picker"
                        style={{
                            position: "absolute",
                            bottom: "100%",
                            left: 12,
                            marginBottom: 4,
                            background: "#fff",
                            border: "1px solid #ccc",
                            borderRadius: 4,
                            boxShadow: "0 2px 6px rgba(0,0,0,0.1)",
                            fontSize: rem(13),
                            minWidth: 160,
                            zIndex: 10,
                        }}
                    >
                        {mention.suggestions.map((s) => (
                            <button
                                key={s.userId}
                                data-testid={`thread-panel-v3-mention-option-${s.userId}`}
                                type="button"
                                style={{
                                    display: "block",
                                    width: "100%",
                                    textAlign: "left",
                                    padding: "4px 8px",
                                    background: "transparent",
                                    border: "none",
                                    cursor: "pointer",
                                }}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    mention.selectCandidate(s);
                                }}
                            >
                                @{s.userName}
                            </button>
                        ))}
                    </div>
                )}
                <input
                    ref={fileInputRef}
                    data-testid="thread-panel-v3-file-input"
                    style={{ display: "none" }}
                    type="file"
                    multiple
                    onChange={(e) => {
                        attachments.addFiles(e.target.files);
                        e.target.value = "";
                    }}
                />
                <AppTooltip title={t.chat.channel.composer.attachFiles}>
                    <button
                        data-testid="thread-panel-v3-attach"
                        disabled={busy || !root}
                        style={{ fontSize: rem(14) }}
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                    >
                        📎
                    </button>
                </AppTooltip>
                <input
                    data-testid="thread-panel-v3-input"
                    disabled={busy || !root}
                    placeholder={t.chat.channel.thread.replyPlaceholder}
                    style={{ flex: 1, padding: "4px 8px" }}
                    type="text"
                    value={mention.draft}
                    onChange={(e) => {
                        mention.setDraft(e.target.value);
                        mention.setCaret(e.target.selectionStart ?? e.target.value.length);
                    }}
                    onClick={(e) =>
                        mention.setCaret(
                            e.currentTarget.selectionStart ?? e.currentTarget.value.length
                        )
                    }
                    onKeyUp={(e) =>
                        mention.setCaret(
                            e.currentTarget.selectionStart ?? e.currentTarget.value.length
                        )
                    }
                />
                <button
                    data-testid="thread-panel-v3-send"
                    type="submit"
                    disabled={
                        busy ||
                        !root ||
                        attachments.isUploading ||
                        (!mention.draft.trim() &&
                            !attachments.pending.some((p) => p.error === null))
                    }
                >
                    {attachments.isUploading
                        ? t.chat.channel.thread.uploading
                        : t.chat.channel.thread.reply}
                </button>
            </form>
        </div>
    );
}
