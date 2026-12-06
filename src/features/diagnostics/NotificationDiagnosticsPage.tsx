// Plain-text notification diagnostics for a phone we cannot see (MIP-2924). Reached only by
// typing /diagnose/notifications: no link, no nav entry. English only, on purpose.
import { useCallback, useEffect, useState } from "react";

import { subscribeWithAppKeyForDiagnostics } from "../../services/notifications/pushSubscription";

const errText = (e: unknown): string =>
    e instanceof Error ? `${e.name}: ${e.message}` : String(e);

const safe = async (fn: () => unknown): Promise<string> => {
    try {
        const v = await fn();
        return typeof v === "string" ? v : JSON.stringify(v);
    } catch (e) {
        return `ERROR ${errText(e)}`;
    }
};

/** Notification-related flags in localStorage / sessionStorage (name and value; flags only). */
const storageFlags = (): string[] => {
    const out: string[] = [];
    for (const [label, store] of [
        ["localStorage", () => localStorage],
        ["sessionStorage", () => sessionStorage],
    ] as const) {
        try {
            const s = store();
            for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k && /notif|push|permission/i.test(k)) {
                    out.push(`${label}[${k}] = ${s.getItem(k)}`);
                }
            }
        } catch (e) {
            out.push(`${label}: ERROR ${errText(e)}`);
        }
    }
    return out.length ? out : ["(none)"];
};

export const collectReport = async (): Promise<string[]> => {
    const lines: string[] = [];
    const add = (k: string, v: string) => lines.push(`${k}: ${v}`);
    add("time", new Date().toISOString());
    add("userAgent", navigator.userAgent);
    add(
        "display-mode standalone",
        String(window.matchMedia?.("(display-mode: standalone)").matches)
    );
    add("navigator.standalone", String((navigator as { standalone?: boolean }).standalone));
    add("isSecureContext", String(window.isSecureContext));
    add("location.origin", window.location.origin);
    add("typeof Notification", typeof Notification);
    add(
        "Notification.permission",
        typeof Notification === "undefined" ? "n/a" : Notification.permission
    );
    add("serviceWorker in navigator", String("serviceWorker" in navigator));
    add("PushManager in window", String("PushManager" in window));
    if ("serviceWorker" in navigator) {
        add("serviceWorker.controller", String(!!navigator.serviceWorker.controller));
        const reg = await safe(async () => {
            const r = await navigator.serviceWorker.getRegistration();
            if (!r) return "no registration";
            return {
                scope: r.scope,
                active: !!r.active,
                activeState: r.active?.state,
                waiting: !!r.waiting,
                installing: !!r.installing,
            };
        });
        add("registration", reg);
        add(
            "pushManager.permissionState(userVisibleOnly)",
            await safe(async () => {
                const r = await navigator.serviceWorker.getRegistration();
                if (!r) return "no registration";
                return r.pushManager.permissionState({ userVisibleOnly: true });
            })
        );
        add(
            "push subscription (endpoint host only)",
            await safe(async () => {
                const r = await navigator.serviceWorker.getRegistration();
                const sub = await r?.pushManager.getSubscription();
                return sub ? `yes, host ${new URL(sub.endpoint).host}` : "none";
            })
        );
    }
    lines.push("storage flags:", ...storageFlags().map((l) => `  ${l}`));
    return lines;
};

export default function NotificationDiagnosticsPage() {
    const [report, setReport] = useState<string[]>(["collecting..."]);
    const [log, setLog] = useState<string[]>([]);
    const [copied, setCopied] = useState(false);

    const refresh = useCallback(() => {
        void collectReport().then(setReport);
    }, []);
    useEffect(refresh, [refresh]);

    const append = (line: string) => setLog((l) => [...l, line]);

    const askPermission = () => {
        // Nothing is awaited before these calls: they run inside the tap.
        if (typeof Notification === "undefined") {
            append("Notification is undefined");
            return;
        }
        const t0 = performance.now();
        const ms = () => Math.round(performance.now() - t0);
        append(`before: permission=${Notification.permission}`);
        try {
            const p = Notification.requestPermission();
            p.then(
                (a) => {
                    append(`promise form answered "${a}" after ${ms()} ms`);
                    refresh();
                },
                (e) => append(`promise form rejected after ${ms()} ms: ${errText(e)}`)
            );
            // Legacy callback form, also inside the tap.
            const t1 = performance.now();
            Notification.requestPermission((a) =>
                append(
                    `callback form answered "${a}" after ${Math.round(performance.now() - t1)} ms`
                )
            );
        } catch (e) {
            append(`exception after ${ms()} ms: ${errText(e)}`);
        }
        append("(answer in a few ms = no prompt was shown)");
    };

    const trySubscribe = async () => {
        if (typeof Notification === "undefined" || Notification.permission !== "granted") {
            append(
                `subscribe skipped: permission is ${
                    typeof Notification === "undefined" ? "n/a" : Notification.permission
                }, not granted`
            );
            return;
        }
        try {
            const sub = await subscribeWithAppKeyForDiagnostics();
            append(`subscribe OK, endpoint host ${new URL(sub.endpoint).host}`);
            refresh();
        } catch (e) {
            append(`subscribe FAILED ${errText(e)}`);
        }
    };

    const text = [...report, "", "actions:", ...(log.length ? log : ["(none yet)"])].join("\n");

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
        } catch (e) {
            append(`copy failed ${errText(e)}; screenshot instead`);
        }
    };

    return (
        <main style={{ padding: 16, fontFamily: "monospace", fontSize: 13 }}>
            <h1 style={{ fontSize: 16 }}>Notification diagnostics</h1>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
                <button onClick={askPermission}>Ask permission now</button>
                <button onClick={() => void trySubscribe()}>Try to subscribe</button>
                <button onClick={refresh}>Refresh</button>
                <button onClick={() => void copy()}>{copied ? "Copied" : "Copy report"}</button>
            </div>
            <pre
                data-testid="diag-report"
                style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}
            >
                {text}
            </pre>
        </main>
    );
}
