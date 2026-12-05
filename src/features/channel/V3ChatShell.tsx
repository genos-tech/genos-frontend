/**
 * `V3ChatShell` — the proof-of-life mount point for the v3 messaging
 * surfaces.
 *
 * Routes:
 *   /workspace/v3                           — channel list, no pane
 *   /workspace/v3/:channelId                — channel open in main pane
 *   /workspace/v3/:channelId/t/:rootId      — channel + thread side panel
 *
 * Behind `VITE_USE_V3_CHAT` — `isV3ChatEnabled()` returns false in
 * production builds where the flag isn't set, so this entire surface
 * is dormant.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ChannelListV3 } from "./components/ChannelListV3";
import type { ImportableAttachment } from "./components/MessageAttachments";
import { MessagesPaneV3 } from "./components/MessagesPaneV3";
import { ThreadPanelV3 } from "./components/ThreadPanelV3";

import { ModalLoadingFallback } from "../../components/ui/modal/ModalLoadingFallback";
import { paneDivider } from "../../components/ui/paneDivider";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import type { NoteManagementState } from "../../hooks/notes/useNoteManagement";
import { channelService } from "../../services/channel/channelService";
import type { UserProps } from "../../types/admin";

// The rollout gates (`isV3ChatEnabled` / `useIsV3ChatEnabled` /
// `useV3ChatEnabledForKind`) used to live here; they moved to
// `chatRolloutFlags.ts` so flag consumers (App.tsx at boot) don't
// drag this module's import graph — which reaches the message
// composer and the whole BlockNote editor stack — into the initial
// entry chunk. Import flags from there; this module is loaded lazily.

// The import dialog pulls in the markdown converter (and with it
// `@blocknote/core`), so it is fetched only once someone actually asks to
// import an attachment, not with the shell.
const ModalImportMarkdown = lazy(() =>
    import("../notes/common/components/ModalImportMarkdown").then((m) => ({
        default: m.ModalImportMarkdown,
    }))
);

interface V3ChatShellProps {
    /** The signed-in user and the notes state, for "Import as note" on a
     *  markdown/text attachment. Without them the menu is simply absent. */
    myself?: UserProps;
    useNM?: NoteManagementState;
}

export function V3ChatShell({ myself, useNM }: V3ChatShellProps = {}) {
    // The attachment being imported, with the channel it came from (the
    // default destination is that channel's chat note).
    const [importing, setImporting] = useState<{
        file: ImportableAttachment;
        channelId: string;
    } | null>(null);
    const canImport = myself != null && useNM != null;
    // Channel + thread selection live in the URL so they survive
    // reloads and the browser back button does the right thing.
    const { channelId, rootMessageId } = useParams<{
        channelId?: string;
        rootMessageId?: string;
    }>();
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const selected = channelId ?? null;
    const openThread = rootMessageId ?? null;

    const setSelected = useCallback(
        (id: string) => {
            navigate(`/workspace/v3/${id}`);
        },
        [navigate]
    );

    const importAsNote = useCallback(
        (file: ImportableAttachment) => {
            if (selected) setImporting({ file, channelId: selected });
        },
        [selected]
    );

    const closeThread = useCallback(() => {
        if (selected) navigate(`/workspace/v3/${selected}`);
    }, [selected, navigate]);

    const openThreadFor = useCallback(
        (rootId: string) => {
            if (selected) navigate(`/workspace/v3/${selected}/t/${rootId}`);
        },
        [selected, navigate]
    );

    // Best-effort REST refresh on mount so the chat list has fresh
    // server-side `latestMessage` / `unreadCount` denorms. Each
    // channel is upserted into the store via handleChannelCreated so
    // subscribers re-render.
    useEffect(() => {
        let cancelled = false;
        void channelService
            .listChannels()
            .then((channels) => {
                if (cancelled) return;
                for (const ch of channels) channelService.handleChannelCreated(ch);
            })
            .catch(() => {
                /* network error — store stays on cached IDB snapshot */
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // When a channel is selected, kick the incremental sync. The
    // service owns the checkpoint read/write loop — first selection
    // does a full load, subsequent selections only pull rows updated
    // since the persisted `server_time`. See `syncChannel` for the
    // ordering guarantees.
    //
    // The effect cleanup just skips error reporting on unmount/switch;
    // the underlying sync (and its checkpoint write) still completes
    // because partial work is wasted otherwise — the data IS correct
    // up to the captured server_time and the next sync would re-fetch
    // exactly what we already wrote.
    useEffect(() => {
        if (!selected) return;
        let cancelled = false;
        void channelService.syncChannel(selected).catch(() => {
            if (cancelled) return;
            /* network error — pane stays on whatever's cached */
        });
        return () => {
            cancelled = true;
        };
    }, [selected]);

    // Below 900px the three panes become a URL-driven single-pane stack
    // (the same pattern as `MobileChatHome`): list → channel → thread,
    // each full-screen. The URL already carries the whole selection, so
    // "back" is just navigation — browser back works for free, and the
    // thread panel's existing Close button doubles as the back button.
    //
    // The bottom padding mirrors the mobile Homes: the BottomTabBar is
    // fixed at the viewport bottom, and without the reservation it sits
    // on top of the composer.
    const importDialog =
        canImport && importing ? (
            <Suspense
                fallback={<ModalLoadingFallback size="md" onClose={() => setImporting(null)} />}
            >
                <ModalImportMarkdown
                    key={importing.file.url}
                    context={{ kind: "my" }}
                    myself={myself}
                    open={true}
                    useNM={useNM}
                    initialFile={{
                        url: importing.file.url,
                        name: importing.file.name,
                        defaultDestination: {
                            kind: "chat",
                            channelId: importing.channelId,
                            chatType: 0,
                        },
                    }}
                    onClose={() => setImporting(null)}
                />
            </Suspense>
        ) : null;

    if (isMobile) {
        return (
            <div
                data-testid="v3-chat-shell"
                style={{
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                    minWidth: 0,
                    fontFamily: "system-ui, sans-serif",
                    paddingBottom: "var(--mobile-bottom-inset, 60px)",
                }}
            >
                {!selected ? (
                    <ChannelListV3 selectedChannelId={null} fullWidth onSelect={setSelected} />
                ) : openThread ? (
                    <ThreadPanelV3
                        channelId={selected}
                        rootMessageId={openThread}
                        onClose={closeThread}
                        onImportAsNote={canImport ? importAsNote : undefined}
                    />
                ) : (
                    <MessagesPaneV3
                        channelId={selected}
                        onBack={() => navigate("/workspace/v3")}
                        onImportAsNote={canImport ? importAsNote : undefined}
                        onOpenThread={openThreadFor}
                    />
                )}
                {importDialog}
            </div>
        );
    }

    return (
        <div
            data-testid="v3-chat-shell"
            style={{
                display: "flex",
                height: "100%",
                fontFamily: "system-ui, sans-serif",
            }}
        >
            <ChannelListV3 selectedChannelId={selected} onSelect={setSelected} />
            <div style={{ flex: 1, display: "flex", minWidth: 0 }}>
                {selected ? (
                    <>
                        <div
                            style={{
                                flex: 1,
                                display: "flex",
                                flexDirection: "column",
                                minWidth: 0,
                            }}
                        >
                            <MessagesPaneV3
                                channelId={selected}
                                onImportAsNote={canImport ? importAsNote : undefined}
                                onOpenThread={openThreadFor}
                            />
                        </div>
                        {openThread && (
                            <div
                                style={{
                                    width: 360,
                                    borderInlineStart: paneDivider,
                                    display: "flex",
                                    flexDirection: "column",
                                }}
                            >
                                <ThreadPanelV3
                                    channelId={selected}
                                    rootMessageId={openThread}
                                    onClose={closeThread}
                                    onImportAsNote={canImport ? importAsNote : undefined}
                                />
                            </div>
                        )}
                    </>
                ) : (
                    <div style={{ padding: 16, opacity: 0.5 }}>
                        Select a channel from the left.
                    </div>
                )}
            </div>
            {importDialog}
        </div>
    );
}
