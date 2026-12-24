import { useEffect, useState } from "react";

import { useAuth } from "../../../context/authState";
import { useTokenSession } from "../../../hooks/common/useTokenSession";
import { getReport, type ReportDetail } from "../safetyApi";
import { useSafetyOn } from "../safetySwitch";

type Loaded = { status: "ready"; report: ReportDetail };
export type ReportState = Loaded | { status: "loading" | "gone" | "error" | "off" };

// The cards live in a virtual list, which drops a row that scrolls away: without this each one
// would read its report again every time it came back.
const remembered = new Map<string, ReportDetail>();

/** `closed`: the Inbox row says the report was answered, so one we still know as open is old. */
export const useReport = (id: string, closed = false) => {
    const on = useSafetyOn();
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const key = `${sessionKey}:${id}`;
    const [state, setState] = useState<{ key: string; value: ReportState } | null>(null);
    const [attempt, setAttempt] = useState(0);
    const last = remembered.get(key);
    const known = last && closed && last.status === "open" ? undefined : last;
    const missing = !known;

    useEffect(() => {
        if (!on || !missing) return;
        let left = false;
        void getReport(getToken(), id).then((res) => {
            if (res.ok) remembered.set(key, res.data.report);
            if (left) return;
            setState({
                key,
                value: res.ok
                    ? { status: "ready", report: res.data.report }
                    : { status: res.status === 404 ? "gone" : "error" },
            });
        });
        return () => {
            left = true;
        };
    }, [on, id, key, missing, getToken, attempt]);

    let value: ReportState = { status: "loading" };
    if (!on) value = { status: "off" };
    else if (known) value = { status: "ready", report: known };
    else if (state?.key === key) value = state.value;

    return {
        state: value,
        /** What the server says after an answer. */
        update: (report: ReportDetail) => {
            remembered.set(key, report);
            setState({ key, value: { status: "ready", report } });
        },
        /** Read it again: somebody else may have answered. */
        reload: () => {
            remembered.delete(key);
            setState(null);
            setAttempt((n) => n + 1);
        },
    };
};
