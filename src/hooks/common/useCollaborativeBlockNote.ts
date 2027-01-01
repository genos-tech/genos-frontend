import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BlockNoteSchema, PartialBlock, type User } from "@blocknote/core";
import { CommentsExtension } from "@blocknote/core/comments";
import { blocksToYXmlFragment, withCollaboration, YjsThreadStore } from "@blocknote/core/yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import type { EditorState } from "prosemirror-state";
import { yUndoPluginKey } from "y-prosemirror";
import * as Y from "yjs";

import { genosTableOptions } from "../../components/editors/genosBlockSpecs";
import {
    blockPlainText,
    logSanitizeReport,
    sanitizeBlocksForEditor,
    type SanitizeReport,
} from "../../components/editors/safeBlocks";
import { safeInitialContent } from "../../components/editors/safeInitialContent";
import { promptStyleReset } from "../../components/editors/sub/promptStyleReset";
import { seedingEditors } from "../../components/editors/sub/remoteChange";
import { TAB_INDENT_OPTIONS, tabStaysInEditor } from "../../components/editors/sub/tabIndent";
import { createYjsPersistence, destroyYjsPersistence } from "../../db/utils/yjsPersistence";
import { destroyCollabProvider } from "../../features/notes/common/services/destroyCollabProvider";
import { guardThreadStore } from "../../features/safety/filterLine/commentFilter";
import { cameFrom, inWebPart } from "../../features/webPart/webPart";
import { getMessages } from "../../i18n";
import { isDueForRefresh } from "../../services/accessTokenExpiry";
import { UserProps } from "../../types/admin";
import { resolveInsecureFileUrl, upgradeInsecureUrl } from "../../utils/downloadUtils";
import {
    ACCESS_CHECK_UNAVAILABLE,
    createCollabReconnect,
    type CollabReconnect,
} from "./collabReconnect";
import { NoteCommentAuth } from "./noteCommentAuth";

const COLLAB_URL = import.meta.env.VITE_COLLAB_URL;
const MEDIA_URL = import.meta.env.VITE_MEDIA_ROOT_DJANGO;

/** What `isDocumentEmpty` reads of an editor. */
type EmptyCheck = {
    document?: Array<{
        content?: Array<{ type?: string; text?: string }>;
        children?: unknown[];
    }>;
} | null;

export type CollaborationUser = {
    name: string;
    color: string;
};

type UseCollaborativeBlockNoteOptions = {
    documentName: string;
    user: CollaborationUser;
    userId: string;
    myself: UserProps;
    accessToken: string | null;
    schema: BlockNoteSchema<any, any, any>;
    /**
     * Optional mention-capable schema for comment bodies. Passed to
     * `CommentsExtension({ schema })`, which BlockNote stores as
     * `commentEditorSchema` and uses to build EVERY comment editor (composer,
     * reply, edit) and to render committed comments. Supply one built with
     * `buildCommentSchema` (see `CommentEditorWithMentions`) so `@`/`#` chips
     * render inside comments; omit it to keep BlockNote's plain default.
     */
    commentSchema?: BlockNoteSchema<any, any, any>;
    dictionary: any;
    uploadFile?: (file: File) => Promise<string | Record<string, unknown>>;
    initialBody?: PartialBlock[] | any[];
    enableComments?: boolean;
    teamMemberProfiles?: Record<string, UserProps>;
    /**
     * Additional BlockNote extensions to merge into `useCreateBlockNote`'s
     * options (alongside the comments extension when `enableComments` is on).
     *
     * Identity for editor-rebuild deps is derived from each extension's
     * `key` (BlockNote's `createExtension` enforces this), so callers can
     * pass a fresh `[ext1, ext2]` literal on every render without tearing
     * down the editor — as long as the *set of keys* doesn't change.
     */
    extensions?: any[];
};

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

/**
 * Why a disconnected editor will not come back by itself (MIP-2826). "unsynced": the collab server
 * answers again, but someone typed into the offline copy, so the editor is left alone. "refused":
 * the server's refusal was final.
 */
export type OfflineStopped = "unsynced" | "refused" | null;

/**
 * How long the collab server has to answer at all before the note is shown from its saved copy,
 * read-only (MIP-2855). A socket that never opens (the server is down or unreachable) makes the
 * provider retry silently: it reports neither a disconnect nor a refusal, so without this the
 * editor stayed empty. A normal answer takes well under a second.
 */
export const FIRST_ANSWER_TIMEOUT_MS = 10_000;

/** The editor's Yjs undo history (what Cmd+Z walks); none outside a collaborative editor. */
function undoManagerOf(editor: { prosemirrorState?: EditorState } | null | undefined) {
    const state = editor?.prosemirrorState;
    return state ? yUndoPluginKey.getState(state)?.undoManager : undefined;
}

function hasUndoHistory(editor: Parameters<typeof undoManagerOf>[0]): boolean {
    const history = undoManagerOf(editor);
    return !!history && history.undoStack.length + history.redoStack.length > 0;
}

/** One empty line, as an editor with nothing in it reports its document. */
function isBlankBody(body: PartialBlock[]): boolean {
    const [only] = body;
    return (
        body.length === 1 &&
        (only.type ?? "paragraph") === "paragraph" &&
        !(only.content as string | unknown[] | undefined)?.length &&
        !only.children?.length
    );
}

/** The files fetched with the token in a browser: raster pictures. */
const PICTURE_PATH = /\.(?:png|jpe?g|gif|webp|avif|bmp|heic)(?:[?#]|$)/i;

/** A file's address, fetched with the session's token. `cameFrom` keeps the real one, which
 *  zooming, downloading and the phone app use. */
const resolveWithToken = async (url: string) => cameFrom(await resolveInsecureFileUrl(url), url);

/**
 * What the live editor shows a file from. The cookie is not there in a browser that blocks it,
 * nor in a screen of the phone app (MIP-3500), so pictures are fetched with the token (MIP-3744).
 * A browser streams video and audio from their own address; the phone app fetches those too.
 */
const resolveLiveFileUrl = async (url: string) =>
    inWebPart() || PICTURE_PATH.test(url) ? resolveWithToken(url) : upgradeInsecureUrl(url);

function buildAvatarUrl(path: string | undefined): string {
    if (!path) return "";
    if (path.startsWith("http://") || path.startsWith("https://")) return path;
    return MEDIA_URL ? `${MEDIA_URL}/${path}` : path;
}

export function useCollaborativeBlockNote({
    documentName,
    user,
    userId,
    myself,
    accessToken,
    schema,
    commentSchema,
    dictionary,
    uploadFile,
    initialBody,
    enableComments = false,
    teamMemberProfiles,
    extensions,
}: UseCollaborativeBlockNoteOptions) {
    const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
    // The provider's `authorizedScope` from its latest authentication:
    // `"readonly"` when Django resolves this user to Viewer by any path
    // (explicit grant, Team Note folder, project, chat). Collab re-checks
    // access on every connect, so a reconnect after a role change updates
    // it. `undefined` until then, and for an editor with no provider.
    const [collabScope, setCollabScope] = useState<string | undefined>(undefined);
    const [offlineStopped, setOfflineStopped] = useState<OfflineStopped>(null);
    const seededRef = useRef(false);
    // The Y.Doc that holds the note's text: synced, or filled with the saved copy. Until the
    // current one does, the editor is empty and typing into it would be saved as the whole body
    // (MIP-2838). Kept per document, so a rebuild starts over without a reset.
    const [loadedDoc, setLoadedDoc] = useState<Y.Doc | null>(null);
    // Bumped to build a fresh provider and Y.Doc once the collab server answers again.
    const [generation, setGeneration] = useState(0);
    // The Y.Doc whose note is shown from its saved copy, in an editor of its own, read-only,
    // instead of from the Y.Doc (kept per document, like `loadedDoc`). The saved copy is written
    // into a Y.Doc only once the server's document has synced and is empty: a copy written before
    // that, or by someone who may not write, stays on this device (in the Y.Doc and the browser's
    // cache of it) and syncs in later beside the server's body, under another client id, so the
    // body shows twice (MIP-2827, MIP-2890). Why it is shown:
    // - "offline": the document has not synced. The server never answered (MIP-2855), refused, or
    //   dropped before the first sync. Ends when it syncs: then a fresh provider and Y.Doc start
    //   over, so the body comes from the server alone.
    // - "viewer": synced, empty on the server, and this person may only read. Ends when the
    //   document changes (someone who may write filled it), and the editor follows it again.
    const [savedCopyDoc, setSavedCopyDoc] = useState<Y.Doc | null>(null);
    const savedCopyReasonRef = useRef<"offline" | "viewer" | null>(null);
    // The current provider's `authorizedScope`, as a ref: `seedDocument` reads it in a callback.
    const scopeRef = useRef<string | undefined>(undefined);
    // The current provider heard from the server (any answer, a refusal included), and it
    // went down before syncing. Refs, set in the provider's callbacks: the React status lags a
    // render behind, and after a rebuild it still holds the previous document's value.
    const answeredRef = useRef(false);
    const droppedRef = useRef(false);
    const editorRef = useRef<any>(null);
    const initialBodyRef = useRef(initialBody);
    initialBodyRef.current = initialBody;

    // The token the provider presents when it (re)authenticates. A ref, not a memo dependency: the
    // access token now renews every ~25 min (MIP-2242), and a new token must not rebuild the
    // provider and the Y.Doc under someone who is typing.
    const accessTokenRef = useRef(accessToken);
    accessTokenRef.current = accessToken;
    const teamIdRef = useRef(myself.teamId);
    teamIdRef.current = myself.teamId;
    const hasAccessToken = !!accessToken;

    const syncedRef = useRef(false);
    const fragmentRef = useRef<Y.XmlFragment | null>(null);
    // The current provider's reconnect-after-refusal state (null with no
    // provider). Read by `seedDocument`; see there.
    const reconnectRef = useRef<CollabReconnect | null>(null);

    // Hocuspocus + IDB callbacks fire async. If the host component
    // unmounts (or the provider gets rebuilt due to a documentName /
    // accessToken change) before `onConnect` / `onSynced` /
    // `onDisconnect` returns, calling `setConnectionStatus` triggers
    // React's "state update on unmounted component" warning. Guard the
    // setter with this ref so callbacks for the prior provider are no-ops
    // after teardown.
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);
    const safeSetConnectionStatus = useCallback((s: ConnectionStatus) => {
        if (mountedRef.current) setConnectionStatus(s);
    }, []);
    const collabScopeRef = useRef<string | undefined>(undefined);
    const safeSetCollabScope = useCallback((scope: string | undefined) => {
        collabScopeRef.current = scope;
        if (mountedRef.current) setCollabScope(scope);
    }, []);

    const safeSetOfflineStopped = useCallback((stopped: OfflineStopped) => {
        if (mountedRef.current) setOfflineStopped(stopped);
    }, []);

    const markLoaded = useCallback((fragment: Y.XmlFragment) => {
        if (mountedRef.current) setLoadedDoc(fragment.doc);
    }, []);

    const showSavedCopyInstead = useCallback(
        (fragment: Y.XmlFragment, reason: "offline" | "viewer") => {
            savedCopyReasonRef.current = reason;
            if (mountedRef.current) setSavedCopyDoc(fragment.doc);
        },
        []
    );

    const isDocumentEmpty = useCallback((fragment: Y.XmlFragment, editor: EmptyCheck): boolean => {
        const content = fragment.toJSON();
        if (!content || content === "" || content === "<undefined></undefined>") return true;

        // Tiptap initializes Yjs with a default empty paragraph before sync.
        // Check via the editor's document if the content is just a single empty block.
        if (editor) {
            const doc = editor.document;
            if (!doc || doc.length === 0) return true;
            if (doc.length === 1) {
                const block = doc[0];
                const hasNoContent =
                    !block.content ||
                    block.content.length === 0 ||
                    (block.content.length === 1 &&
                        block.content[0].type === "text" &&
                        block.content[0].text === "");
                const hasNoChildren = !block.children || block.children.length === 0;
                if (hasNoContent && hasNoChildren) return true;
            }
        }
        return false;
    }, []);

    const seedDocument = useCallback(
        (fragment: Y.XmlFragment) => {
            if (seededRef.current) return;
            // Already shown from the saved copy, outside the Y.Doc.
            if (savedCopyReasonRef.current) return;

            const body = initialBodyRef.current;
            if (!body || body.length === 0) return;

            const editor = editorRef.current;
            if (!syncedRef.current) {
                // Not synced (a refusal, the socket closing, a REST copy that arrives late, the
                // server never answering). A document this device has cached is the live text as
                // last synced here: edits to it merge with the server's. Not while a reconnect is
                // pending (MIP-921), though: the next attempt is likely to sync.
                if (!isDocumentEmpty(fragment, editor)) {
                    if (reconnectRef.current?.pending) return;
                    seededRef.current = true;
                    markLoaded(fragment);
                    return;
                }
                // Nothing cached: show the saved copy, read-only, and write nothing into the
                // Y.Doc. It used to be written in after the retries ran out, and stayed in the
                // browser's cache: the next open showed it beside the server's body (MIP-2827).
                showSavedCopyInstead(fragment, "offline");
                return;
            }

            if (!isDocumentEmpty(fragment, editor)) {
                seededRef.current = true;
                markLoaded(fragment);
                return;
            }

            // Typed here and taken back: a blank "stored body" arriving now is the page handing
            // the editor's own line back, and writing it dropped the redo (MIP-3036). Not counted
            // as seeded: a stored body with text that arrives late must still be written in.
            if (isBlankBody(body) && hasUndoHistory(editor)) {
                markLoaded(fragment);
                return;
            }

            seededRef.current = true;
            // Someone who may only read: the server would refuse the write, and the copy would
            // stay on this device, to show beside the body an editor writes later (MIP-2890).
            if (scopeRef.current === "readonly") {
                showSavedCopyInstead(fragment, "viewer");
                return;
            }
            // A read-only editor (the note editors are, until the body is in: MIP-2838) loses a
            // local write: the binding puts the shared document back, and the empty paragraph it
            // holds was stored for the note (MIP-2878). That happens when the document syncs
            // after the access-check retries, before the editor re-renders as editable. Then the
            // copy goes straight into the shared document, which the binding shows.
            const writeBody = (blocks: PartialBlock[]) => {
                if (editor.isEditable === false) {
                    blocksToYXmlFragment(editor, blocks as never, fragment);
                } else {
                    editor.replaceBlocks(editor.document, blocks);
                }
                // Loading the body is not this person's edit, and both writes above are
                // recorded as one: Cmd+Z right after opening emptied the body (MIP-3036).
                undoManagerOf(editor)?.clear();
            };
            setTimeout(() => {
                if (!editor) return;
                // A block the schema cannot build (an unknown type, a code language the editor has
                // no id for, ...) used to reject the whole body here and the catch swallowed it:
                // the note opened with its title and no body (MIP-1601). Such blocks degrade to
                // plain text instead, and a failure that is left is logged, never silent.
                const report: SanitizeReport = { degraded: 0, skipped: 0 };
                seedingEditors.add(editor);
                try {
                    const safe = sanitizeBlocksForEditor(body, editor, report);
                    logSanitizeReport("seeding the note body", report);
                    writeBody(safe);
                    markLoaded(fragment);
                } catch (error) {
                    console.error("[editor] could not seed the note body:", error);
                    try {
                        const text = body.map((b) => blockPlainText(b)).filter(Boolean);
                        writeBody(
                            (text.length > 0
                                ? text.map((content) => ({ type: "paragraph", content }))
                                : [{ type: "paragraph" }]) as PartialBlock[]
                        );
                        markLoaded(fragment);
                    } catch {
                        // The editor is gone (unmounted); nothing is left to seed.
                    }
                } finally {
                    seedingEditors.delete(editor);
                }
            }, 0);
        },
        [isDocumentEmpty, markLoaded, showSavedCopyInstead]
    );

    const { doc, provider, idbProvider, fragment, reconnect } = useMemo(() => {
        seededRef.current = false;
        syncedRef.current = false;
        fragmentRef.current = null;
        reconnectRef.current = null;
        savedCopyReasonRef.current = null;
        scopeRef.current = undefined;
        answeredRef.current = false;
        droppedRef.current = false;

        const yjsDoc = new Y.Doc();
        const frag = yjsDoc.getXmlFragment("document-store");

        if (!COLLAB_URL || !hasAccessToken) {
            return {
                doc: yjsDoc,
                provider: null,
                idbProvider: null,
                fragment: frag,
                reconnect: null,
            };
        }

        // Persist Yjs update history to IndexedDB keyed by documentName.
        // On the next open the stored updates are replayed into the doc
        // synchronously (in IndexedDB terms: before the WebSocket round-trip),
        // so the editor renders with content on the first frame instead of
        // showing blank for the ~200-300 ms the Hocuspocus connection takes.
        // New write-updates are forwarded automatically; no manual sync needed.
        //
        // Via `createYjsPersistence`, not the y-indexeddb constructor: the
        // raw provider writes from inside a Yjs update observer and lets
        // IndexedDB errors escape into the transaction, which takes the
        // Hocuspocus observer and the editor's own sync down with it. See
        // that module for the failure it removes.
        const idb = createYjsPersistence(documentName, yjsDoc);

        const trySeedFallback = () => {
            if (!seededRef.current && !reconnect.cancelled) {
                seedDocument(frag);
            }
        };

        const probe = (done: (ok: boolean, final?: boolean) => void) => {
            const probeDoc = new Y.Doc();
            const probeProvider = new HocuspocusProvider({
                url: COLLAB_URL,
                name: documentName,
                document: probeDoc,
                token: () => accessTokenRef.current ?? "",
                // Any refusal but "could not check access" means no (access was removed, MIP-2837),
                // unless the token is about to expire: genos-collab refuses an expired one the same
                // way, and the next try sends the renewed token.
                onAuthenticationFailed: ({ reason }) =>
                    done(
                        false,
                        reason !== ACCESS_CHECK_UNAVAILABLE &&
                            !isDueForRefresh(accessTokenRef.current, Date.now())
                    ),
                onSynced: (data) => {
                    if (data?.state !== false) done(true);
                },
            });
            // Later, not here: `done` runs inside one of the provider's own callbacks.
            return () => {
                setTimeout(() => {
                    destroyCollabProvider(probeProvider);
                    probeDoc.destroy();
                }, 0);
            };
        };

        // The collab server answers again after the fast attempts ran out.
        const onRecovered = () => {
            if (reconnect.cancelled || !mountedRef.current) return;
            // Start over on a fresh provider and Y.Doc. Nothing of ours to take out first: an
            // unsynced document never gets the saved copy written in (it is shown beside it), and
            // edits to a cached or synced one are in the browser's cache, which the new Y.Doc
            // replays before it syncs (MIP-2827).
            reconnect.cancel();
            // Not "disconnected", or the new document is taken for one that dropped at once.
            setConnectionStatus("connecting");
            setGeneration((n) => n + 1);
        };

        const reconnect = createCollabReconnect(
            () => hocuspocusProvider,
            // The last reconnect went unanswered: where a refusal would have
            // left us, with the offline copy.
            () => {
                droppedRef.current = true;
                safeSetConnectionStatus("disconnected");
                trySeedFallback();
            },
            {
                slow: {
                    probe,
                    onRecovered,
                    // Refused for good: say so ("Not connected"), as a first refusal does.
                    onRefused: () => safeSetOfflineStopped("refused"),
                },
            }
        );

        const hocuspocusProvider = new HocuspocusProvider({
            url: COLLAB_URL,
            name: documentName,
            document: yjsDoc,
            token: () => accessTokenRef.current ?? "",
            onConnect: () => {
                answeredRef.current = true;
                safeSetConnectionStatus("connected");
            },
            onAuthenticated: () => {
                answeredRef.current = true;
                scopeRef.current = hocuspocusProvider.authorizedScope;
                safeSetCollabScope(hocuspocusProvider.authorizedScope);
            },
            onDisconnect: () => {
                answeredRef.current = true;
                droppedRef.current = true;
                safeSetConnectionStatus("disconnected");
                // If we disconnected before ever syncing, seed immediately
                if (!syncedRef.current) trySeedFallback();
            },
            onAuthenticationFailed: ({ reason }) => {
                answeredRef.current = true;
                droppedRef.current = true;
                // When the collab server could not ask the api whether we may
                // open this document (it is restarting), this schedules a
                // reconnect instead of leaving the person with a dead editor.
                // Until the attempts are used up the offline copy below is
                // held back (see `seedDocument`), so the status reads
                // "disconnected" throughout, as it always has.
                reconnect.refused(reason);
                // Any other reason is not retried (see `refused`).
                if (reason !== ACCESS_CHECK_UNAVAILABLE) safeSetOfflineStopped("refused");
                safeSetConnectionStatus("disconnected");
                trySeedFallback();
            },
            onSynced: (data) => {
                // The provider also reports `state: false`, when the socket closes: reading that
                // as "synced" set the status back to "connected" right after `onDisconnect`,
                // so a drop was never visible (MIP-2790).
                if (data?.state === false) return;
                answeredRef.current = true;
                // It answered after all, while the saved copy is on screen. Start over on a fresh
                // provider and Y.Doc, so the editor is bound to the document before it syncs and
                // the body comes from the server alone.
                if (savedCopyReasonRef.current === "offline") {
                    if (reconnect.cancelled || !mountedRef.current) return;
                    reconnect.cancel();
                    setConnectionStatus("connecting");
                    setGeneration((n) => n + 1);
                    return;
                }
                reconnect.settle();
                safeSetOfflineStopped(null);
                safeSetConnectionStatus("connected");
                syncedRef.current = true;
                fragmentRef.current = frag;
                markLoaded(frag);
                seedDocument(frag);
            },
        });
        reconnectRef.current = reconnect;

        return {
            doc: yjsDoc,
            provider: hocuspocusProvider,
            idbProvider: idb,
            fragment: frag,
            reconnect,
        };
        // `generation` is not read above: a bump is how the connection is rebuilt.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        documentName,
        hasAccessToken,
        seedDocument,
        generation,
        markLoaded,
        safeSetCollabScope,
        safeSetConnectionStatus,
        safeSetOfflineStopped,
    ]);

    // Hand a renewed token to the open connection. genos-collab re-checks access with the token the
    // connection opened with, and that one expires after 30 min: it keeps the connection on the new
    // one only if it is signed, unexpired and the same user (access.js renewConnectionToken).
    useEffect(() => {
        if (!provider || !accessToken) return;
        try {
            provider.sendStateless(JSON.stringify({ type: "token", token: accessToken }));
        } catch {
            // Not connected: it authenticates with the current token when it connects.
        }
    }, [provider, accessToken]);

    // The server has not answered at all (MIP-2855): say so, and show the saved copy read-only.
    useEffect(() => {
        if (!provider) return;
        const timer = setTimeout(() => {
            if (!mountedRef.current || syncedRef.current || answeredRef.current) return;
            savedCopyReasonRef.current = "offline";
            setConnectionStatus("disconnected");
            setSavedCopyDoc(doc);
        }, FIRST_ANSWER_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [provider, doc]);
    // The saved copy has arrived: the editor shows it, built without the provider. Until then a
    // copy from the browser's cache, if there is one, stays on screen, read-only.
    const showSavedCopy = !!provider && savedCopyDoc === doc && initialBody !== undefined;
    const editorProvider = showSavedCopy ? null : provider;
    // Rebuild the read-only editor if the saved copy changes while it is shown (it is read once).
    const savedCopyKey = useMemo(
        () => (showSavedCopy ? JSON.stringify(initialBody) : ""),
        [showSavedCopy, initialBody]
    );

    // A viewer sees the saved copy until the document changes: someone who may write has filled
    // it. Then the editor follows the document again, which now holds the body once.
    useEffect(() => {
        if (savedCopyDoc !== doc || savedCopyReasonRef.current !== "viewer") return;
        const onChange = () => {
            // The listener goes in the cleanup below, once the state change re-renders.
            if (savedCopyReasonRef.current !== "viewer") return;
            savedCopyReasonRef.current = null;
            markLoaded(fragment);
            if (mountedRef.current) setSavedCopyDoc(null);
        };
        fragment.observeDeep(onChange);
        return () => fragment.unobserveDeep(onChange);
    }, [savedCopyDoc, doc, fragment, markLoaded]);

    // A new provider (another document, or a refreshed token) hasn't been
    // granted anything yet: don't carry the previous document's scope over.
    // Nor its connection status: this one has not answered yet (MIP-2855).
    useEffect(() => {
        safeSetCollabScope(undefined);
        safeSetOfflineStopped(null);
        safeSetConnectionStatus("connecting");
    }, [provider, safeSetCollabScope, safeSetOfflineStopped, safeSetConnectionStatus]);

    // Retry seeding when initialBody arrives after sync or connection failure
    useEffect(() => {
        if (!seededRef.current && fragment && initialBody && initialBody.length > 0) {
            // Seed if we've already synced or if THIS provider's connection failed (the status
            // can still be the previous document's for a render after a rebuild).
            if (syncedRef.current || (connectionStatus === "disconnected" && droppedRef.current)) {
                seedDocument(fragment);
            }
        }
    }, [initialBody, seedDocument, fragment, connectionStatus]);

    const threadStore = useMemo(() => {
        if (!enableComments || !editorProvider) return null;
        // A comment's text goes past the API, so the content filter is asked first (MIP-3694).
        return guardThreadStore(
            new YjsThreadStore(
                userId,
                doc.getMap("threads"),
                new NoteCommentAuth(userId, () => collabScopeRef.current === "readonly")
            ),
            () => ({ accessToken: accessTokenRef.current, teamId: teamIdRef.current })
        );
    }, [doc, editorProvider, userId, enableComments]);

    // `resolveUsers` is invoked by the comments extension on demand to look up
    // display info for a given user id. We MUST keep its identity stable across
    // re-renders, otherwise `commentsExtension` (which depends on it) becomes a
    // new reference, which makes `useCreateBlockNote`'s deps array change,
    // which destroys and rebuilds the entire BlockNote editor — caret + Yjs
    // awareness included.
    //
    // `teamMemberProfiles` is refreshed every 60s by `useTeamManagement` (a
    // setInterval that re-runs the `popTeamUsers` worker). Without the ref
    // indirection here, every minute that ticked the editor was being torn
    // down mid-typing and the cursor disappeared.
    const teamMemberProfilesRef = useRef(teamMemberProfiles);
    const myselfRef = useRef(myself);
    useEffect(() => {
        teamMemberProfilesRef.current = teamMemberProfiles;
    }, [teamMemberProfiles]);
    useEffect(() => {
        myselfRef.current = myself;
    }, [myself]);

    const resolveUsers = useCallback(async (userIds: string[]): Promise<User[]> => {
        const profiles = teamMemberProfilesRef.current ?? {};
        const me = myselfRef.current;
        const allProfiles: Record<string, UserProps> = {
            ...profiles,
            [me.userId]: me,
        };
        return userIds.map((id) => {
            const profile = allProfiles[id];
            if (profile) {
                return {
                    id,
                    username: profile.userName,
                    avatarUrl: buildAvatarUrl(profile.avatarImgPath),
                };
            }
            return { id, username: getMessages().app.collaboration.unknownUser, avatarUrl: "" };
        });
    }, []);

    // Lifecycle cleanup runs in the order WebSocket → IndexedDB persistence
    // → Y.Doc. The provider must come down before its underlying doc is
    // destroyed (otherwise it can attempt to post a final awareness frame to
    // a freed structure); IndexedDB persistence is independent but is closed
    // first so its in-flight transactions finish against a live doc. The
    // Yjs doc itself was never being destroyed previously — Hocuspocus and
    // y-indexeddb both hold references to it, but neither calls `destroy()`,
    // so its internal stores leaked across tab switches until garbage
    // collection caught up.
    useEffect(() => {
        return () => {
            // First, so no reconnect fires at a provider that is going away.
            reconnect?.cancel();
            if (provider) destroyCollabProvider(provider);
        };
    }, [provider, reconnect]);

    useEffect(() => {
        return () => {
            // Resolves once the connection is closed; never rejects. An
            // unmount has nothing to wait for, so don't.
            void destroyYjsPersistence(idbProvider);
        };
    }, [idbProvider]);

    useEffect(() => {
        return () => {
            doc?.destroy();
        };
    }, [doc]);

    // Snapshot `commentSchema` in a ref for the same reason as
    // `teamMemberProfiles`/`extensions` above: it's rebuilt whenever the
    // mention spec's deps change (notably the 60s `teamMemberProfiles`
    // refresh), and baking its identity into `commentsExtension`'s deps would
    // tear down and rebuild the WHOLE editor every minute. The comment editors
    // read it (as `commentEditorSchema`) at their own build time; a stale
    // capture is fine because the `mention` spec resolves the CURRENT display
    // name via `useResolvedUserName` at render — exactly how the main editor's
    // own `schema` (also excluded from the rebuild deps) already behaves.
    const commentSchemaRef = useRef(commentSchema);
    commentSchemaRef.current = commentSchema;

    const commentsExtension = useMemo(() => {
        if (!threadStore) return null;
        return CommentsExtension({
            threadStore,
            resolveUsers,
            schema: commentSchemaRef.current,
        });
    }, [threadStore, resolveUsers]);

    // The caller passes `extensions` as a fresh array literal on every
    // render; reading the latest value from a ref (rather than baking the
    // array reference into the editor-options memo deps) keeps the editor
    // from being rebuilt every render while still letting us include the
    // current extension list when the options are recomputed.
    const extensionsRef = useRef(extensions);
    extensionsRef.current = extensions;

    // Stable fingerprint that only changes when the *set* of extensions
    // (by `key`) changes — see the JSDoc on `extensions` for why this is
    // safe to use as the editor-rebuild dep.
    const extensionsFingerprint = (extensions ?? [])
        .map((ext: { key?: string } | null | undefined) => ext?.key ?? "")
        .join("|");

    // NOTE: BlockNote 0.49 removed the `codeBlock` option from
    // `useCreateBlockNote`. Syntax-highlighted code blocks are now
    // configured via `createCodeBlockSpec(codeBlockOptions)` on the
    // schema instead, so callers of this hook must add it themselves
    // (see `bnMyNoteEditor`, `bnChatNoteEditor`, `bnTaskNoteEditor`,
    // `bnTaskPreview`).
    const editorOptions = useMemo(() => {
        // Every document-style editor (notes, task bodies) indents with Tab and
        // keeps the key when there is nothing to indent (MIP-664).
        const extraExtensions = [
            ...(extensionsRef.current ?? []),
            tabStaysInEditor,
            promptStyleReset,
        ];

        if (!editorProvider) {
            const opts: Record<string, any> = {
                ...TAB_INDENT_OPTIONS,
                tables: genosTableOptions,
                schema,
                resolveFileUrl: resolveWithToken,
                dictionary,
                uploadFile,
                // No collab server: the body goes in as `initialContent`, where one block the
                // schema cannot build would otherwise throw out of the editor's constructor.
                initialContent: safeInitialContent(initialBody, "opening the note body"),
            };
            if (extraExtensions.length > 0) {
                opts.extensions = [...extraExtensions];
            }
            return opts;
        }

        const allExtensions = [...extraExtensions];
        if (commentsExtension) {
            allExtensions.push(commentsExtension);
        }

        // Since BlockNote 0.52 the `collaboration` option only takes effect when
        // the options go through `withCollaboration`. This hook casts its options
        // to `any`, so TypeScript would not notice a missing wrap: every
        // collaborative editor would silently stop syncing. `withCollaboration`
        // APPENDS the Yjs binding to `extensions` (so the full list has to be
        // here already: setting `opts.extensions` after it would drop the binding),
        // turns the built-in history off in favour of the Yjs undo, and sets the
        // placeholder initial content.
        const opts: Record<string, any> = withCollaboration({
            ...TAB_INDENT_OPTIONS,
            tables: genosTableOptions,
            schema,
            dictionary,
            uploadFile,
            resolveFileUrl: resolveLiveFileUrl,
            ...(allExtensions.length > 0 ? { extensions: allExtensions } : {}),
            collaboration: {
                // Hocuspocus types `awareness` as `Awareness | null`; BlockNote's
                // option wants `Awareness | undefined`. This hook creates the
                // provider without `awareness: null`, so it always has one.
                provider: editorProvider as never,
                fragment,
                user,
            },
        });

        return opts;
        // `savedCopyKey`: the read-only saved copy is `initialContent`, read when the editor is made.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        editorProvider,
        savedCopyKey,
        schema,
        dictionary,
        uploadFile,
        fragment,
        user,
        commentsExtension,
        extensionsFingerprint,
    ]);

    const editor = useCreateBlockNote(editorOptions as any, [
        editorProvider,
        savedCopyKey,
        documentName,
        commentsExtension,
        extensionsFingerprint,
    ]);

    editorRef.current = editor;

    return {
        editor,
        provider,
        connectionStatus,
        offlineStopped,
        collabScope,
        threadStore,
        /**
         * False while the editor does not hold the note's live text: keep it read-only. That
         * includes the saved copy shown when the server never answered (MIP-2855).
         */
        bodyLoaded: !provider || (savedCopyDoc !== doc && loadedDoc === doc),
        /**
         * True only while the note's text is still on its way (MIP-3043): the editor is empty
         * and read-only and a "Loading…" view belongs on it. False once it has loaded, and
         * also while a saved copy is on screen: that is readable text, which a loader would hide.
         * And once the connection is down with nothing to show: the wait is over, and a loader
         * there would never end.
         */
        bodyLoading:
            !!provider &&
            savedCopyDoc !== doc &&
            loadedDoc !== doc &&
            connectionStatus !== "disconnected",
    };
}
