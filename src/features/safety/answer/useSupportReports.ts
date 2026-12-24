import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { listSupportReports, type ReportRow } from "../safetyApi";
import { useSafetyOn } from "../safetySwitch";

/**
 * The reports that wait for Genos support. The server gives them to a support account and an empty
 * list to everybody else, so this is null for nearly everyone. A report that is also in the
 * reader's Inbox, as the owner or an editor of its team, is left to that row (`inInbox`).
 */
export const useSupportReports = (inInbox: ReadonlySet<string>) => {
    const on = useSafetyOn();
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const [rows, setRows] = useState<ReportRow[]>([]);
    const [before, setBefore] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);

    const load = useCallback(
        async (from: string | null) => {
            const res = await listSupportReports(getToken(), from);
            if (!res.ok) return null;
            return res.data;
        },
        [getToken]
    );

    useEffect(() => {
        if (!on || !sessionKey) return;
        let left = false;
        void load(null).then((page) => {
            if (left || !page) return;
            setRows(page.reports);
            setBefore(page.nextBefore);
        });
        return () => {
            left = true;
        };
    }, [on, sessionKey, load]);

    const more = async () => {
        setLoading(true);
        const page = await load(before);
        setLoading(false);
        setFailed(!page);
        if (!page) return;
        setRows((prev) => [...prev, ...page.reports]);
        setBefore(page.nextBefore);
    };

    const shown = on ? rows.filter((row) => !inInbox.has(row.id)) : [];
    const hasMore = on && before !== null;
    // Also with nothing to show yet: a later page may have some.
    return shown.length > 0 || hasMore
        ? { rows: shown, more: hasMore ? more : null, loading, failed }
        : null;
};
