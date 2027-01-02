import { parseServerTime } from "../../features/tasks/utils/relativeAge";
import { requestOpenSettings } from "./settingsEvents";

/**
 * From another Settings tab (Developer's API keys), to the AI apps tab with the "Connect your
 * AI" panel open (MIP-4352). The panel is not mounted on that other tab, so the request is
 * remembered (`takePendingSetup`) and the modal, which owns the tab, is asked to switch.
 */
export const openConnectAppPanel = () => {
    pendingSetup = true;
    window.dispatchEvent(new Event(OPEN_AI_APPS_EVENT));
};

/**
 * "Check the setup" from outside Settings (the Genos page, MIP-2022): the panel is not mounted
 * until Settings → AI apps is, so the request is remembered and the panel takes it on mount.
 * `takePendingSetup` reads it once.
 */
let pendingSetup = false;

export const requestConnectSetup = () => {
    pendingSetup = true;
    requestOpenSettings("aiApps");
};

export const takePendingSetup = (): boolean => {
    const was = pendingSetup;
    pendingSetup = false;
    return was;
};

/** The panel's anchor. */
export const CONNECT_APP_PANEL_ID = "connect-ai-app";

/** A link inside Settings to the AI apps tab (see `openConnectAppPanel`). */
export const OPEN_AI_APPS_EVENT = "genos:open-settings-ai-apps";

/**
 * The panel's "Plan & Usage" link asks the Settings modal (which owns the tab) to switch
 * to that tab. A window event: the panel does not know its host.
 */
export const OPEN_PLAN_EVENT = "genos:open-settings-plan-usage";

export const openPlanUsage = () => window.dispatchEvent(new Event(OPEN_PLAN_EVENT));

/**
 * The most recent `lastUsedAt` among the connections, as the string the API sent, or
 * `null` when none has ever been used (or none parses). "Agent activity seen" reads
 * this: it is the last time any connected app called Genos, which is the one thing the
 * server already records (no new table).
 */
export const latestActivity = (
    connections: ReadonlyArray<{ lastUsedAt: string | null }>
): string | null => {
    let best: { at: string; ms: number } | null = null;
    for (const c of connections) {
        if (!c.lastUsedAt) continue;
        const ms = parseServerTime(c.lastUsedAt);
        if (ms !== null && (!best || ms > best.ms)) best = { at: c.lastUsedAt, ms };
    }
    return best?.at ?? null;
};
