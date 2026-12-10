import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { channelService } from "../../../services/channel/channelService";
import type { CardFacet } from "../../../types/channel";
import { ChatProps, MessageProps, ThreadProps } from "../../../types/chat";
import type { ProjectStatusDef } from "../../../types/tasks";
import { startOfTodayMs } from "../../../utils/calendarDate";
import {
    buildCardMatcher,
    DEFAULT_PM_FILTER_STATE,
    filterCards,
    isNarrowing,
    PmFilterState,
    readStoredState,
    stateKey,
    writeStoredState,
} from "../utils/pmCardFilter";

/**
 * The project chat's card filter (MIP-3053), as one hook for the pane.
 *
 * It holds the choice (per project, on this device), reads the facts the choice is judged on, and
 * hands back a FILTERED VIEW of the chat: the same chat with fewer messages. Every position-based
 * piece of the pane (the message list, `indexMap`, the first-unread landing, the seen-bubble read
 * cursor, jump-to-message) is then given the view, and agrees with the list on screen without
 * knowing a filter exists.
 *
 * "All tasks" costs nothing: no facts are read and the chat is returned untouched.
 *
 * Fails OPEN. A filter that cannot reach its facts shows every card and says so; it never leaves
 * a chat blank. While the first facts are on their way the list is empty, not full: showing all
 * and then shrinking would land the pane (first unread, scroll) on the wrong card.
 */

/** Facts read this recently are used as they are when the chat opens. */
const FACTS_FRESH_MS = 10_000;
/** A burst of card changes is one read. */
const REFRESH_DEBOUNCE_MS = 400;

type Facts = { facets: ReadonlyMap<number, CardFacet>; at: number };
// Per chat, for the session: reopening the chat shows the filter at once, then refreshes.
const factsCache = new Map<string, Facts>();

/** Test-only. */
export const __resetPmCardFilterCache = (): void => {
    factsCache.clear();
};

type Entry = {
    channelId: string | null;
    facets: ReadonlyMap<number, CardFacet> | null;
    status: "idle" | "loading" | "ready" | "failed";
    /** Bumped each time a read lands: the meaning of positions in the view changed. */
    version: number;
};
const IDLE: Entry = { channelId: null, facets: null, status: "idle", version: 0 };

/** What the facts depend on in the cards the chat holds: change one and they are read again. A
 *  status change rewrites the card, and a new comment moves its count. */
const cardSignature = (messages: readonly MessageProps[]): string => {
    let out = "";
    for (const m of messages) {
        if (m.taskId == null) continue;
        out += `${m.taskId}:${m.tsUpdated}:${m.taskCommentCount ?? m.numReplies ?? 0}:${m.taskStatus ?? ""};`;
    }
    return out;
};

const countCards = (list: readonly MessageProps[]): number =>
    list.reduce((n, m) => n + (m.taskId != null ? 1 : 0), 0);

/**
 * The project a chat belongs to. The chat usually carries it (`chat.project`), but a chat opened
 * from a URL on a cold load can have been built before its project was known, and then never has
 * it: found in a real browser, where a saved filter then never came back after a reload. The
 * channel itself always knows (`projectId`), so it is the second source.
 */
export const useChatProjectId = (
    chat: ChatProps | ThreadProps | null | undefined
): number | null => {
    const channelId =
        chat != null && chat.chatType === 3 && typeof chat.chatId === "string"
            ? (chat.chatId as unknown as string)
            : null;
    const ofChannel = useSyncExternalStore(
        channelService.subscribe,
        () =>
            channelId
                ? (channelService.getSnapshot().channels.get(channelId)?.projectId ?? null)
                : null,
        () => null
    );
    return chat?.project?.projectId ?? ofChannel;
};

export type PmCardFilterHandle = {
    /** A project chat the filter applies to. When false nothing else here matters. */
    enabled: boolean;
    state: PmFilterState;
    setState: (next: PmFilterState) => void;
    /** The choice narrows something (and has not been paused). */
    narrowing: boolean;
    /** The list on screen IS narrowed. */
    filtering: boolean;
    /** The first facts are not here yet: the list is empty for the moment. */
    loading: boolean;
    /** The facts could not be read: every card is shown. */
    failed: boolean;
    /** The filter is on but stepped aside to show a card the user opened on purpose. */
    paused: boolean;
    resume: () => void;
    retry: () => void;
    /** Cards shown / cards in the chat. */
    shown: number;
    total: number;
    /** The chat to hand to everything that works by position. */
    viewChat: ChatProps | ThreadProps;
    /** The chat's own messages, whatever the filter hides. */
    fullMessages: readonly MessageProps[];
    /** The messages on screen: `fullMessages`, or the ones the filter keeps. */
    viewMessages: readonly MessageProps[];
    /** Changes whenever the meaning of positions in the view does; "" while not filtering. */
    viewKey: string;
};

type Args = {
    chat: ChatProps | ThreadProps | null | undefined;
    /** `useChatProjectId(chat)`. */
    projectId: number | null;
    statusRows: readonly ProjectStatusDef[];
};

const NO_MESSAGES: MessageProps[] = [];

export const usePmCardFilter = ({
    chat,
    projectId: resolvedProjectId,
    statusRows,
}: Args): PmCardFilterHandle => {
    const isPm = chat != null && chat.chatType === 3 && typeof chat.chatId === "string";
    const channelId = isPm ? (chat.chatId as unknown as string) : null;
    const projectId = isPm ? resolvedProjectId : null;
    const enabled = channelId != null && projectId != null;

    // --- the choice, per project ------------------------------------------------------------
    const [state, setStateRaw] = useState<PmFilterState>(DEFAULT_PM_FILTER_STATE);
    const [paused, setPaused] = useState(false);
    const [loadedFor, setLoadedFor] = useState<number | null>(null);
    if (projectId !== loadedFor) {
        // Derived on change, so the first render of a project already has its own choice.
        setLoadedFor(projectId);
        setStateRaw(projectId == null ? DEFAULT_PM_FILTER_STATE : readStoredState(projectId));
        setPaused(false);
    }
    const setState = useCallback(
        (next: PmFilterState) => {
            setStateRaw(next);
            setPaused(false);
            if (projectId != null) writeStoredState(projectId, next);
        },
        [projectId]
    );

    const narrowing = enabled && isNarrowing(state) && !paused;

    // --- the facts --------------------------------------------------------------------------
    const [entry, setEntry] = useState<Entry>(IDLE);
    const requestRef = useRef(0);
    const channelRef = useRef<string | null>(null);
    useEffect(() => {
        channelRef.current = channelId;
    }, [channelId]);

    const load = useCallback(() => {
        if (channelId == null) return;
        const request = ++requestRef.current;
        const held = factsCache.get(channelId);
        setEntry((prev) =>
            prev.channelId === channelId && prev.facets
                ? prev
                : held
                  ? { channelId, facets: held.facets, status: "ready", version: prev.version + 1 }
                  : { channelId, facets: null, status: "loading", version: prev.version }
        );
        channelService
            .fetchCardFacets(channelId)
            .then((list) => {
                if (request !== requestRef.current || channelRef.current !== channelId) return;
                const facets = new Map(list.map((f) => [f.taskId, f]));
                factsCache.set(channelId, { facets, at: Date.now() });
                setEntry((prev) => ({
                    channelId,
                    facets,
                    status: "ready",
                    version: prev.version + 1,
                }));
            })
            .catch(() => {
                if (request !== requestRef.current || channelRef.current !== channelId) return;
                // Keep the facts already held, if any; else fail open.
                setEntry((prev) =>
                    prev.channelId === channelId && prev.facets
                        ? prev
                        : { channelId, facets: null, status: "failed", version: prev.version }
                );
            });
    }, [channelId]);

    // Read when the filter turns on (or the chat changes), unless the facts are fresh.
    useEffect(() => {
        if (!narrowing || channelId == null) return;
        const held = factsCache.get(channelId);
        if (held && Date.now() - held.at < FACTS_FRESH_MS) {
            setEntry((prev) =>
                prev.channelId === channelId && prev.facets === held.facets
                    ? prev
                    : {
                          channelId,
                          facets: held.facets,
                          status: "ready",
                          version: prev.version + 1,
                      }
            );
            return;
        }
        load();
    }, [narrowing, channelId, load]);

    // Read again when a card changes, and when the window comes back.
    const messages = (chat?.messages ?? NO_MESSAGES) as MessageProps[];
    const signature = useMemo(
        () => (narrowing ? cardSignature(messages) : ""),
        [narrowing, messages]
    );
    const firstSignature = useRef<string | null>(null);
    useEffect(() => {
        if (!narrowing) {
            firstSignature.current = null;
            return;
        }
        // The first value is the one the read above already answers.
        if (firstSignature.current === null) {
            firstSignature.current = signature;
            return;
        }
        if (firstSignature.current === signature) return;
        firstSignature.current = signature;
        const timer = setTimeout(load, REFRESH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [narrowing, signature, load]);

    useEffect(() => {
        if (!narrowing) return;
        const again = () => {
            if (document.visibilityState === "hidden") return;
            const held = channelRef.current ? factsCache.get(channelRef.current) : undefined;
            if (!held || Date.now() - held.at >= FACTS_FRESH_MS) load();
        };
        window.addEventListener("focus", again);
        document.addEventListener("visibilitychange", again);
        return () => {
            window.removeEventListener("focus", again);
            document.removeEventListener("visibilitychange", again);
        };
    }, [narrowing, load]);

    // --- the view ---------------------------------------------------------------------------
    const facts = entry.channelId === channelId ? entry : IDLE;
    const haveFacts = narrowing && facts.facets !== null;
    const loading = narrowing && !haveFacts && facts.status !== "failed";
    const failed = narrowing && !haveFacts && facts.status === "failed";
    const filtering = haveFacts;

    const matcher = useMemo(
        () =>
            haveFacts && facts.facets
                ? buildCardMatcher(state, facts.facets, statusRows, startOfTodayMs())
                : null,
        [haveFacts, facts.facets, state, statusRows]
    );
    const viewMessages = useMemo<readonly MessageProps[]>(() => {
        if (loading) return NO_MESSAGES;
        if (!matcher) return messages;
        return filterCards(messages, matcher);
    }, [loading, matcher, messages]);

    const viewChat = useMemo(() => {
        if (chat == null || viewMessages === messages) return chat as ChatProps | ThreadProps;
        return { ...chat, messages: viewMessages as MessageProps[] } as ChatProps;
    }, [chat, viewMessages, messages]);

    // --- a card opened on purpose, and the filter hides it ----------------------------------
    const handled = useRef<string | null>(null);
    const target = chat?.moveToSpecificIndex;
    const nonce = chat ? ((chat as ChatProps).jumpNonce ?? "") : "";
    useEffect(() => {
        if (!filtering || !target || channelId == null) return;
        const key = `${channelId}:${target}:${nonce}`;
        if (handled.current === key) return;
        const inChat = messages.some((m) => m.messageIdWithChatId === target);
        if (!inChat) return;
        handled.current = key;
        const visible = viewMessages.some((m) => m.messageIdWithChatId === target);
        if (!visible) setPaused(true);
    }, [filtering, target, nonce, channelId, messages, viewMessages]);

    const total = useMemo(() => countCards(messages), [messages]);
    const shown = useMemo(() => (loading ? 0 : countCards(viewMessages)), [loading, viewMessages]);
    const resume = useCallback(() => setPaused(false), []);

    return {
        enabled,
        state,
        setState,
        narrowing,
        filtering,
        loading,
        failed,
        paused: enabled && isNarrowing(state) && paused,
        resume,
        retry: load,
        shown,
        total,
        viewChat,
        fullMessages: messages,
        viewMessages,
        viewKey: filtering || loading ? `${stateKey(state)}@${facts.version}` : "",
    };
};
