/**
 * The device settings that also follow the account (MIP-2763).
 *
 * localStorage stays what every setting is read from (first paint, offline).
 * `SyncedPreferencesBridge` copies the account's value into it, and a setter
 * calls `pushPreference` to send a change back.
 */

export interface SyncedPreference {
    localKey: string;
    /** The account keys (`ui_settings`) this device value is stored under, or
     *  null when the device holds nothing readable. */
    toServer: (raw: string) => Record<string, unknown> | null;
    /** The device value for what the account holds, or null when it holds none. */
    fromServer: (get: (key: string) => unknown) => string | null;
    /** A shipped default: never uploaded by the one-time copy, so a new device
     *  can't write it over what another device chose. */
    isDefault?: (raw: string) => boolean;
}

const parse = (raw: string): unknown => {
    try {
        return JSON.parse(raw);
    } catch {
        return undefined;
    }
};

const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);

/** Stored as a plain string ("teal", "week", "jpy"). */
const text = (localKey: string, key: string, def?: string): SyncedPreference => ({
    localKey,
    toServer: (raw) => (raw ? { [key]: raw } : null),
    fromServer: (get) => {
        const v = get(key);
        return typeof v === "string" && v ? v : null;
    },
    isDefault: (raw) => raw === def,
});

/** Stored as a JSON array. */
const list = (localKey: string, key: string, def: unknown[]): SyncedPreference => ({
    localKey,
    toServer: (raw) => {
        const v = parse(raw);
        return Array.isArray(v) ? { [key]: v } : null;
    },
    fromServer: (get) => {
        const v = get(key);
        return Array.isArray(v) ? JSON.stringify(v) : null;
    },
    isDefault: (raw) => raw === JSON.stringify(def),
});

/** Stored as `{ [field]: boolean }`. */
const flag = (localKey: string, key: string, field: string, def: boolean): SyncedPreference => ({
    localKey,
    toServer: (raw) => {
        const v = parse(raw);
        return isObject(v) && typeof v[field] === "boolean" ? { [key]: v[field] } : null;
    },
    fromServer: (get) => {
        const v = get(key);
        return typeof v === "boolean" ? JSON.stringify({ [field]: v }) : null;
    },
    isDefault: (raw) => raw === JSON.stringify({ [field]: def }),
});

const columns: SyncedPreference = {
    localKey: "genos.taskTable.columnPrefs.v1",
    toServer: (raw) => {
        const v = parse(raw);
        return isObject(v) && Array.isArray(v.fields) && isObject(v.visibility)
            ? { taskTableColumnOrder: v.fields, taskTableColumnVisibility: v.visibility }
            : null;
    },
    fromServer: (get) => {
        const fields = get("taskTableColumnOrder");
        const visibility = get("taskTableColumnVisibility");
        if (!Array.isArray(fields) && !isObject(visibility)) return null;
        return JSON.stringify({
            fields: Array.isArray(fields) ? fields : [],
            visibility: isObject(visibility) ? visibility : {},
        });
    },
    isDefault: (raw) => raw === JSON.stringify({ fields: [], visibility: {} }),
};

export const SYNCED_PREFERENCES: SyncedPreference[] = [
    columns,
    list("genos.taskTable.sortTiers.v2", "taskTableSortTiers", [
        { field: "priority", direction: "desc" },
    ]),
    list("genos.sprintBoard.sortTiers.v2", "sprintBoardSortTiers", []),
    text("genos-color-theme", "accentColor", "purple"),
    flag("genos-spotlight-preferences:v1", "spotlightAiAnswers", "aiAnswers", true),
    list("genos-quick-reactions", "quickReactions", ["👍", "👀", "✅"]),
    flag("genos-double-click-todo-preference:v1", "doubleClickTodo", "enabled", true),
    flag(
        "genos-quick-add-required-fields-preference:v1",
        "quickAddRequiredFields",
        "enforce",
        false
    ),
    text("genos-calendar-view-preference", "calendarView", "month"),
    text("genos-task-diagram-view", "taskDiagramView", "graph"),
    text("genos-task-workload-view", "taskWorkloadView", "person"),
    list("genos-calendar-selected-sources", "calendarSources", []),
    text("genos.currency", "currency"),
];

const changeListeners = new Map<string, Set<() => void>>();

/** Called when the account's value replaced (or cleared) the device's. */
export const onPreferenceSynced = (localKey: string, listener: () => void): (() => void) => {
    const set = changeListeners.get(localKey) ?? new Set();
    changeListeners.set(localKey, set.add(listener));
    return () => void set.delete(listener);
};

let sink: ((key: string, value: unknown) => void) | null = null;

export const setPreferenceSink = (next: typeof sink): void => {
    sink = next;
};

const readRaw = (localKey: string): string | null => {
    try {
        return window.localStorage.getItem(localKey);
    } catch {
        return null;
    }
};

/** Send what the device now holds under `localKey` to the account. Call it
 *  after writing localStorage, from the user's action only. */
export const pushPreference = (localKey: string): void => {
    const pref = SYNCED_PREFERENCES.find((p) => p.localKey === localKey);
    const raw = readRaw(localKey);
    if (!pref || raw === null || !sink) return;
    for (const [key, value] of Object.entries(pref.toServer(raw) ?? {})) sink(key, value);
};

/** Apply a fresh account blob: the account wins; what only this device has is
 *  copied up once. */
export const reconcilePreferences = (get: (key: string) => unknown): void => {
    for (const pref of SYNCED_PREFERENCES) {
        const raw = readRaw(pref.localKey);
        const synced = pref.fromServer(get);
        if (synced !== null) {
            if (synced !== raw) {
                try {
                    window.localStorage.setItem(pref.localKey, synced);
                } catch {
                    continue;
                }
            }
        } else if (raw !== null && !pref.isDefault?.(raw)) {
            pushPreference(pref.localKey);
        }
        // Every time, not only on a change: an in-memory copy may still hold the
        // previous user's value after the sign-in wipe.
        changeListeners.get(pref.localKey)?.forEach((l) => l());
    }
};
