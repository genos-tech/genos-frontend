import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useOptionalAccessToken } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { INBOX_RESYNC_EVENT, type InboxResyncDetail } from "../../inbox/inboxResyncEvent";
import { inWebPart } from "../../webPart/webPart";
import { listSupportReports, type ReportRow } from "../safetyApi";
import { useSafetyOn } from "../safetySwitch";

/** A list read this recently is not read again by opening the tab or coming back to the app. */
export const SUPPORT_REREAD_AFTER_MS = 60_000;

type Loaded = {
    session: string;
    rows: ReportRow[];
    before: string | null;
    /** "Show more" was used: a new first page would take those rows away again. */
    paged: boolean;
    support: boolean;
};

const NONE: Loaded = { session: "", rows: [], before: null, paged: false, support: false };

/**
 * The reports that wait for Genos support. The server gives them to a support account and an empty
 * list to everybody else, so this is nothing for nearly everyone. A report that is also in the
 * reader's Inbox, as the owner or an editor of its team, is left to that row (`inInbox`).
 *
 * Read ONCE for the whole app (`useInboxManagement`), so the Inbox icon, the Requests tab and the
 * list share it (MIP-4300). It is read when the app starts and when the Requests tab opens
 * (`refresh`). Somebody in support (MIP-4301) is also read again when the server says their Inbox
 * changed, which is how a new report reaches an open app, and on coming back to the app, as is
 * somebody who has a report waiting. Nobody else is read again.
 */
export const useSupportReports = (inInbox: ReadonlySet<string>) => {
    const on = useSafetyOn();
    const accessToken = useOptionalAccessToken();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const [loaded, setLoaded] = useState<Loaded>(NONE);
    // Answered, or not there for this person any more: off the count at once. The card stays and
    // says what happened until the list is read again.
    const [settled, setSettled] = useState<ReadonlySet<string>>(() => new Set());
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const lastRead = useRef<{ session: string; at: number } | null>(null);

    const load = useCallback(
        async (from: string | null) => {
            const res = await listSupportReports(getToken(), from);
            if (!res.ok) return null;
            return res.data;
        },
        [getToken]
    );

    const refresh = useCallback(
        async (now = false) => {
            // A screen of the phone app has no Inbox (MIP-3743).
            if (!on || !sessionKey || inWebPart()) return;
            const last = lastRead.current;
            const fresh =
                last?.session === sessionKey && Date.now() - last.at < SUPPORT_REREAD_AFTER_MS;
            if (fresh && !now) return;
            const read = { session: sessionKey, at: Date.now() };
            lastRead.current = read;
            const page = await load(null);
            // Another account, or a newer read, since.
            if (lastRead.current !== read) return;
            if (!page) {
                lastRead.current = null;
                return;
            }
            setLoaded({
                session: sessionKey,
                rows: page.reports,
                before: page.nextBefore,
                paged: false,
                support: page.isSupport === true,
            });
        },
        [on, sessionKey, load]
    );

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const more = async () => {
        setLoading(true);
        const page = await load(loaded.before);
        setLoading(false);
        setFailed(!page);
        if (!page) return;
        setLoaded((prev) => ({
            ...prev,
            rows: [...prev.rows, ...page.reports],
            before: page.nextBefore,
            paged: true,
        }));
    };

    // Nothing of another account's list stays on screen or in the count.
    const current = on && loaded.session === sessionKey ? loaded : NONE;
    const shown = useMemo(
        () => current.rows.filter((row) => !inInbox.has(row.id)),
        [current.rows, inInbox]
    );
    const waiting = shown.filter((row) => !settled.has(`${sessionKey}:${row.id}`)).length;

    // Somebody else may have answered one meanwhile, or a new one may have come.
    const watch = (waiting > 0 || current.support) && !current.paged;
    useEffect(() => {
        if (!watch) return;
        const look = () => {
            if (document.visibilityState === "visible") void refresh();
        };
        document.addEventListener("visibilitychange", look);
        return () => document.removeEventListener("visibilitychange", look);
    }, [watch, refresh]);

    // A new report for support: the server says "your Inbox changed" (or the socket was away).
    const listen = current.support && !current.paged;
    useEffect(() => {
        if (!listen) return;
        const onChanged = (e: Event) => {
            const { reason } = (e as CustomEvent<InboxResyncDetail>).detail;
            if (reason === "server" || reason === "reconnect") void refresh(true);
        };
        window.addEventListener(INBOX_RESYNC_EVENT, onChanged);
        return () => window.removeEventListener(INBOX_RESYNC_EVENT, onChanged);
    }, [listen, refresh]);

    // Per account: what one may not read says nothing about the next one's list.
    const settle = useCallback(
        (id: string) => {
            const key = `${sessionKey}:${id}`;
            setSettled((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
        },
        [sessionKey]
    );

    const hasMore = current.before !== null;
    // Also with nothing to show yet: a later page may have some.
    const list =
        shown.length > 0 || hasMore
            ? { rows: shown, more: hasMore ? more : null, loading, failed, onSettled: settle }
            : null;
    return { list, waiting, refresh };
};

export type SupportReportsState = ReturnType<typeof useSupportReports>;
