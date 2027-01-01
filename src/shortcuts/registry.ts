/**
 * The shortcut registry (MIP-1275): ONE table of every keyboard shortcut a
 * person can look up, with the chord per platform, the scope it lives in and
 * the label it prints. Handlers match through it, Settings and tooltips print
 * from it, so a key, a platform difference or a modifier order is written once.
 *
 * What is NOT here: widget keys (Enter submits a field, Escape closes a popup,
 * arrows move inside a list) and the editor's own chords. Those are not
 * shortcuts a person looks up; genos-docs `design/evidence/MIP-1275.md` lists them.
 *
 * Matching is deliberately the same as the `if`s it replaced: a chord names the
 * modifiers that MUST be held and the ones that must NOT be, and ignores the
 * rest (the letter shortcuts have always ignored Shift; Cmd+K has always
 * ignored everything but its own modifier). `src/__tests__/shortcutRegistry`
 * pins that over every modifier combination on both platforms.
 *
 * A `rebindable` shortcut can be changed by the member in Settings -> Shortcuts (MIP-2413):
 * `keys` is then only its default. Matching and printing read the member's chord first.
 */
import type { DeepPartial, Messages } from "../i18n/types";
import { isMac } from "../utils/platform";
import { getOverrides, isRecording } from "./overrides";

export type Platform = "mac" | "other";
export type Modifier = "ctrl" | "meta" | "alt" | "shift";

export type Chord = {
    /** `KeyboardEvent.key`. A single letter matches in either case; a list matches any of its keys. */
    key: string | readonly string[];
    /** Held for the chord to match. Also the order they are printed in. */
    mods: readonly Modifier[];
    /** Must NOT be held. A modifier in neither list is ignored. */
    forbid?: readonly Modifier[];
    /**
     * A member's own chord (MIP-2413): also match the physical key when the layout types a
     * non-Latin character there. The built-in chords match `event.key` only.
     */
    physical?: true;
};

/** The part of an event the matcher reads (a `KeyboardEvent`, or a test's plain object). */
export type KeyLike = {
    key: string;
    /** `KeyboardEvent.code`, the physical key. Read for custom chords only. */
    code?: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
};

/** A shortcut is a key chord, or a display-only entry whose code lives elsewhere. */
export type ShortcutKind = "chord" | "gesture" | "pointer";

/**
 * Where a shortcut applies. Two entries may share keys only in different
 * scopes, and the test names every such pair (see `KNOWN_OVERLAPS`).
 */
export type ShortcutScope =
    | "global"
    | "notes"
    | "chat"
    | "composer"
    | "taskCreate"
    | "taskTable"
    | "taskBoard"
    | "calendar"
    | "huddle";

/** The Settings group a shortcut is listed under. */
export type ShortcutGroup =
    | "global"
    | "chat"
    | "editing"
    | "table"
    | "board"
    | "calendar"
    | "huddle";

/** What a handler may do when the key is pressed inside a text field. */
export type EditablePolicy = "allow" | "skip";

export type ShortcutCatalog = DeepPartial<Messages>;

export type ShortcutDef = {
    kind: ShortcutKind;
    scope: ShortcutScope;
    group: ShortcutGroup;
    /**
     * Chords per platform. The first is the one printed; the rest are also
     * accepted (the composer takes Cmd OR Ctrl+Enter on both platforms).
     * Empty for a gesture / pointer entry.
     */
    keys: Record<Platform, readonly Chord[]>;
    /** Row label, read from the existing `settings.shortcuts` strings. Takes a partial catalog so the locale test can read raw files. */
    label: (t: ShortcutCatalog) => string | undefined;
    /**
     * Fire while the focus is in an input, textarea or contenteditable? One answer, or one
     * per platform (the letter chords skip editors on Windows/Linux only, see `LETTER_EDITABLE`).
     */
    editable: EditablePolicy | Record<Platform, EditablePolicy>;
    /**
     * This shortcut wins over an editor chord on the same keys (Cmd/Ctrl+K: Spotlight,
     * not BlockNote's link popover, MIP-1310). `useShortcut` then listens in the capture
     * phase and stops the event after the handler runs, so the editor never sees the key.
     * The overlap test lets a claiming shortcut share keys with `EDITOR_CHORDS`.
     */
    claimsEditor?: true;
    /**
     * The key caps a display-only entry prints, one cap per element and joined with "+"
     * (`["Ctrl", "Home / End"]`). A cap may list alternatives ("Home / End"). A chord entry
     * prints its chord instead, and the cycle gesture composes its own words.
     */
    parts?: readonly string[];
    /**
     * A form shortcut: its handler binds with `useShortcut(..., { within })` and
     * fires only for a key pressed inside its own surface, so it cannot fire
     * together with the same chord used elsewhere (Cmd/Ctrl+Enter in the chat
     * composer vs an open create-task panel, MIP-1312). The overlap test lets a
     * contained shortcut share keys with one in another scope.
     */
    contained?: true;
    /**
     * The member can give this shortcut another chord (MIP-2413). Only global, single-chord
     * app commands: grid and roving keys follow the ARIA patterns, a gesture or a click is
     * not a chord, and send / undo mirror keys the editor binds itself.
     */
    rebindable?: true;
};

const NONE: Record<Platform, readonly Chord[]> = { mac: [], other: [] };

/**
 * The `Ctrl+Alt+<letter>` family (MIP-1311). On Windows and Linux BlockNote's own
 * `Mod-Alt-c` (code block) is the same chord (`Mod` is Ctrl there), so pressing it in a
 * composer or note opened the calendar AND made a code block; AltGr+letter, which
 * reports ctrl+alt, has the same exposure in any text field. Ken's decision: the global
 * chord does nothing while typing in an editor or text field, and the editor keeps its
 * key. The Mac chord (Ctrl+Cmd) overlaps nothing, so it keeps working everywhere.
 */
const LETTER_EDITABLE: Record<Platform, EditablePolicy> = { mac: "allow", other: "skip" };

/**
 * `Ctrl+Cmd+<letter>` on Mac, `Ctrl+Alt+<letter>` elsewhere. The "other"
 * modifier is forbidden so the Mac chord never fires on Alt and vice versa;
 * Shift is ignored (a backward cycle still surrenders to a letter).
 */
const letter = (key: string): Record<Platform, readonly Chord[]> => ({
    mac: [{ key, mods: ["ctrl", "meta"], forbid: ["alt"] }],
    other: [{ key, mods: ["ctrl", "alt"], forbid: ["meta"] }],
});

/** Cmd+Shift+Arrows on Mac, Alt+Shift+Arrows elsewhere; Ctrl and the other modifier must be up. */
const holdShift = (key: readonly string[]): Record<Platform, readonly Chord[]> => ({
    mac: [{ key, mods: ["meta", "shift"], forbid: ["alt", "ctrl"] }],
    other: [{ key, mods: ["alt", "shift"], forbid: ["meta", "ctrl"] }],
});

export const SHORTCUTS = {
    "global.spotlight": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: {
            mac: [{ key: "k", mods: ["meta"] }],
            other: [{ key: "k", mods: ["ctrl"] }],
        },
        label: (t) => t.settings?.shortcuts?.global?.rows?.spotlight,
        editable: "allow",
        claimsEditor: true,
    },
    "global.tasksNew": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("t"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.tasksNew,
        editable: LETTER_EDITABLE,
    },
    "global.notesNew": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("n"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.notesNew,
        editable: LETTER_EDITABLE,
    },
    // "/" jumps to the notes sidebar's filter field (MIP-1431). It is a bare key, so it never
    // fires in a text field: there it is a character. Only the Notes page listens.
    "notes.filter": {
        kind: "chord",
        scope: "notes",
        group: "global",
        keys: {
            mac: [{ key: "/", mods: [], forbid: ["ctrl", "meta", "alt"] }],
            other: [{ key: "/", mods: [], forbid: ["ctrl", "meta", "alt"] }],
        },
        label: (t) => t.settings?.shortcuts?.global?.rows?.filterNotes,
        editable: "skip",
    },
    // The open note tabs (MIP-2708). Their listeners are `useNoteTabShortcuts`, mounted by the
    // tab strip, so they exist only where the strip is on screen. Ctrl+W alone is the browser's.
    "notes.closeTab": {
        kind: "chord",
        rebindable: true,
        scope: "notes",
        group: "global",
        keys: letter("w"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.closeNoteTab,
        editable: LETTER_EDITABLE,
    },
    // Two keys, so not rebindable (a custom chord is one letter or digit). AltGr+arrow types
    // nothing, so these work while typing on every platform.
    "notes.switchTab": {
        kind: "chord",
        scope: "notes",
        group: "global",
        keys: {
            mac: [{ key: ["ArrowLeft", "ArrowRight"], mods: ["ctrl", "meta"], forbid: ["alt"] }],
            other: [{ key: ["ArrowLeft", "ArrowRight"], mods: ["ctrl", "alt"], forbid: ["meta"] }],
        },
        label: (t) => t.settings?.shortcuts?.global?.rows?.switchNoteTab,
        editable: "allow",
    },
    "global.calendar": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("c"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.calendar,
        editable: LETTER_EDITABLE,
    },
    "global.meetClipboard": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("m"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.meetClipboard,
        editable: LETTER_EDITABLE,
    },
    "global.history": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("h"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.openHistory,
        editable: LETTER_EDITABLE,
    },
    "global.taskGraph": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("g"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.openTaskDiagram,
        editable: LETTER_EDITABLE,
    },
    "global.todo": {
        kind: "chord",
        rebindable: true,
        scope: "global",
        group: "global",
        keys: letter("x"),
        label: (t) => t.settings?.shortcuts?.global?.rows?.openTodo,
        editable: LETTER_EDITABLE,
    },
    // Hold Cmd (Alt elsewhere) and tap Ctrl. The listener stays in
    // `useGlobalServiceShortcut` (it needs the keyup and the overlay state); the
    // entry exists so Settings and the sidebar tooltip print it from one place.
    "global.cycle": {
        kind: "gesture",
        scope: "global",
        group: "global",
        keys: NONE,
        label: (t) => t.settings?.shortcuts?.global?.rows?.cycle,
        editable: "allow",
    },
    // Cmd/Ctrl+Z while an undo toast is up (MIP-1274). The listener lives in
    // `useUndoableAction` (module-level, installed on the first undoable action); it asks
    // the registry what matches. Cmd OR Ctrl on both platforms, as it has always been.
    "global.undo": {
        kind: "chord",
        scope: "global",
        group: "global",
        keys: {
            mac: [
                { key: "z", mods: ["meta"], forbid: ["shift", "alt"] },
                { key: "z", mods: ["ctrl"], forbid: ["shift", "alt"] },
            ],
            other: [
                { key: "z", mods: ["ctrl"], forbid: ["shift", "alt"] },
                { key: "z", mods: ["meta"], forbid: ["shift", "alt"] },
            ],
        },
        label: (t) => t.settings?.shortcuts?.global?.rows?.undo,
        editable: "skip",
    },
    "chat.switchTab": {
        kind: "chord",
        scope: "chat",
        group: "chat",
        keys: holdShift(["ArrowLeft", "ArrowRight"]),
        label: (t) => t.settings?.shortcuts?.chat?.rows?.switchTab,
        editable: "skip",
    },
    "chat.moveSelection": {
        kind: "chord",
        scope: "chat",
        group: "chat",
        keys: holdShift(["ArrowUp", "ArrowDown"]),
        label: (t) => t.settings?.shortcuts?.chat?.rows?.moveSelection,
        editable: "skip",
    },
    // Cmd+click (Alt+click elsewhere) on a message. A click, so display-only.
    "chat.openThread": {
        kind: "pointer",
        scope: "chat",
        group: "chat",
        keys: NONE,
        label: (t) => t.settings?.shortcuts?.chat?.rows?.openThread,
        editable: "allow",
    },
    // Send, in every composer. Cmd OR Ctrl on both platforms, as it has always been.
    "composer.send": {
        kind: "chord",
        scope: "composer",
        group: "editing",
        keys: {
            mac: [
                { key: "Enter", mods: ["meta"] },
                { key: "Enter", mods: ["ctrl"] },
            ],
            other: [
                { key: "Enter", mods: ["ctrl"] },
                { key: "Enter", mods: ["meta"] },
            ],
        },
        label: (t) => t.settings?.shortcuts?.editing?.rows?.send,
        editable: "allow",
    },
    "taskCreate.submit": {
        kind: "chord",
        scope: "taskCreate",
        group: "editing",
        keys: {
            mac: [{ key: "Enter", mods: ["meta"] }],
            other: [{ key: "Enter", mods: ["ctrl"] }],
        },
        label: (t) => t.settings?.shortcuts?.editing?.rows?.createTask,
        editable: "allow",
        contained: true,
    },
    // The task table's grid keys (MIP-1230). Their code is `gridNav.ts` / `useGridNav.tsx`
    // (one tab stop, arrows between cells) and `cellEditors.tsx` (Escape); they are listed
    // here so Settings can show them, not matched through the registry. Same keys on both
    // platforms. A test pins them to `intentForKey`.
    "table.move": {
        kind: "gesture",
        scope: "taskTable",
        group: "table",
        keys: NONE,
        parts: ["← ↑ ↓ →"],
        label: (t) => t.settings?.shortcuts?.table?.rows?.move,
        editable: "allow",
    },
    "table.rowEdges": {
        kind: "gesture",
        scope: "taskTable",
        group: "table",
        keys: NONE,
        parts: ["Home / End"],
        label: (t) => t.settings?.shortcuts?.table?.rows?.rowEdges,
        editable: "allow",
    },
    "table.gridEdges": {
        kind: "gesture",
        scope: "taskTable",
        group: "table",
        keys: NONE,
        parts: ["Ctrl", "Home / End"],
        label: (t) => t.settings?.shortcuts?.table?.rows?.gridEdges,
        editable: "allow",
    },
    "table.page": {
        kind: "gesture",
        scope: "taskTable",
        group: "table",
        keys: NONE,
        parts: ["PageUp / PageDown"],
        label: (t) => t.settings?.shortcuts?.table?.rows?.page,
        editable: "allow",
    },
    "table.activate": {
        kind: "gesture",
        scope: "taskTable",
        group: "table",
        keys: NONE,
        parts: ["Enter / Space"],
        label: (t) => t.settings?.shortcuts?.table?.rows?.activate,
        editable: "allow",
    },
    "table.cancel": {
        kind: "gesture",
        scope: "taskTable",
        group: "table",
        keys: NONE,
        parts: ["Esc"],
        label: (t) => t.settings?.shortcuts?.table?.rows?.cancel,
        editable: "allow",
    },
    // The task board's keys (MIP-1402). Their code is `useBoardRovingNav` (one Tab stop per
    // column, arrows between cards and columns; `hooks/common/roving`), the card's own
    // `Clickable` (Enter) and the drag library's keyboard sensor (Space and what follows); they
    // are listed here so Settings can show them, not matched through the registry. Same keys on
    // both platforms. A test pins them to `columnMove`.
    "board.move": {
        kind: "gesture",
        scope: "taskBoard",
        group: "board",
        keys: NONE,
        parts: ["← ↑ ↓ →"],
        label: (t) => t.settings?.shortcuts?.board?.rows?.move,
        editable: "allow",
    },
    "board.columnEdges": {
        kind: "gesture",
        scope: "taskBoard",
        group: "board",
        keys: NONE,
        parts: ["Home / End"],
        label: (t) => t.settings?.shortcuts?.board?.rows?.columnEdges,
        editable: "allow",
    },
    "board.boardEdges": {
        kind: "gesture",
        scope: "taskBoard",
        group: "board",
        keys: NONE,
        parts: ["Ctrl", "Home / End"],
        label: (t) => t.settings?.shortcuts?.board?.rows?.boardEdges,
        editable: "allow",
    },
    "board.open": {
        kind: "gesture",
        scope: "taskBoard",
        group: "board",
        keys: NONE,
        parts: ["Enter"],
        label: (t) => t.settings?.shortcuts?.board?.rows?.open,
        editable: "allow",
    },
    "board.lift": {
        kind: "gesture",
        scope: "taskBoard",
        group: "board",
        keys: NONE,
        parts: ["Space"],
        label: (t) => t.settings?.shortcuts?.board?.rows?.lift,
        editable: "allow",
    },
    // The calendar's keys (MIP-1402): the month view is a date grid with ONE Tab stop, the week /
    // 3-day / day views have one per day. Their code is `monthMove` / `columnMove` and
    // `useRovingNav` (`hooks/common/roving`), listed here so Settings can show them, not matched
    // through the registry. Same keys on both platforms. A test pins them to those functions.
    "calendar.move": {
        kind: "gesture",
        scope: "calendar",
        group: "calendar",
        keys: NONE,
        parts: ["← ↑ ↓ →"],
        label: (t) => t.settings?.shortcuts?.calendar?.rows?.move,
        editable: "allow",
    },
    "calendar.edges": {
        kind: "gesture",
        scope: "calendar",
        group: "calendar",
        keys: NONE,
        parts: ["Home / End"],
        label: (t) => t.settings?.shortcuts?.calendar?.rows?.edges,
        editable: "allow",
    },
    "calendar.page": {
        kind: "gesture",
        scope: "calendar",
        group: "calendar",
        keys: NONE,
        parts: ["PageUp / PageDown"],
        label: (t) => t.settings?.shortcuts?.calendar?.rows?.page,
        editable: "allow",
    },
    "calendar.open": {
        kind: "gesture",
        scope: "calendar",
        group: "calendar",
        keys: NONE,
        parts: ["Enter"],
        label: (t) => t.settings?.shortcuts?.calendar?.rows?.open,
        editable: "allow",
    },
    // The keys of a running huddle (MIP-3963). Their code is `features/huddle/callKeys.ts`; they
    // are listed here so Settings can show them, not matched through the registry. Same keys on
    // both platforms. A test pins them to the ones the call names on its buttons.
    "huddle.talk": {
        kind: "gesture",
        scope: "huddle",
        group: "huddle",
        keys: NONE,
        parts: ["Space"],
        label: (t) => t.settings?.shortcuts?.huddle?.rows?.talk,
        editable: "allow",
    },
    "huddle.microphone": {
        kind: "gesture",
        scope: "huddle",
        group: "huddle",
        keys: NONE,
        parts: ["Alt", "Shift", "M"],
        label: (t) => t.settings?.shortcuts?.huddle?.rows?.microphone,
        editable: "allow",
    },
    "huddle.camera": {
        kind: "gesture",
        scope: "huddle",
        group: "huddle",
        keys: NONE,
        parts: ["Alt", "Shift", "V"],
        label: (t) => t.settings?.shortcuts?.huddle?.rows?.camera,
        editable: "allow",
    },
} as const satisfies Record<string, ShortcutDef>;

export type ShortcutId = keyof typeof SHORTCUTS;

/**
 * Chords the rich-text editor binds itself, which can fire together with ours.
 * BlockNote listens on the editor, we listen on `document`, and neither checks
 * `defaultPrevented`, so both run (MIP-1275 evidence, items 1 and 2). They are
 * written down so the test can name every overlap instead of hiding it. An
 * overlap is resolved either by listing it as known, or by the registry
 * shortcut `claimsEditor` (Cmd/Ctrl+K, MIP-1310: BlockNote's link popover never
 * sees the key; the link button still opens it).
 */
export const EDITOR_CHORDS: ReadonlyArray<{ id: string; platform: Platform; chord: Chord }> = [
    { id: "blocknote.link", platform: "mac", chord: { key: "k", mods: ["meta"] } },
    { id: "blocknote.link", platform: "other", chord: { key: "k", mods: ["ctrl"] } },
    // BlockNote "Mod-Alt-c" (code block): Mod is Ctrl on Windows and Linux.
    { id: "blocknote.codeBlock", platform: "other", chord: { key: "c", mods: ["ctrl", "alt"] } },
];

export const SHORTCUT_IDS = Object.keys(SHORTCUTS) as ShortcutId[];

/** The shortcuts a member can change, in registry order. */
export const REBINDABLE_IDS: readonly ShortcutId[] = SHORTCUT_IDS.filter(
    (id) => "rebindable" in SHORTCUTS[id]
);

export const currentPlatform = (): Platform => (isMac() ? "mac" : "other");

const HELD: Record<Modifier, keyof KeyLike> = {
    ctrl: "ctrlKey",
    meta: "metaKey",
    alt: "altKey",
    shift: "shiftKey",
};

/**
 * The Latin letter or digit a key press stands for: what it typed, else the physical key.
 * The fallback covers Mac Option and AltGr typing symbols, non-Latin layouts (Russian,
 * Arabic, Devanagari) and a digit row that types punctuation (AZERTY). A letter key that
 * types ASCII punctuation (Dvorak) is that punctuation, not the letter printed on it.
 */
export const keyToken = (event: Pick<KeyLike, "key" | "code">): string | null => {
    if (/^[a-z0-9]$/i.test(event.key)) return event.key.toLowerCase();
    const physical = /^(Key([A-Z])|Digit([0-9]))$/.exec(event.code ?? "");
    if (!physical) return null;
    if (physical[3]) return physical[3];
    const asciiTyped = /^[\x20-\x7e]$/.test(event.key);
    return asciiTyped ? null : physical[2].toLowerCase();
};

const keyMatches = (chord: Chord, event: KeyLike): boolean => {
    const keys = typeof chord.key === "string" ? [chord.key] : chord.key;
    // A letter matches in either case (Caps Lock, Shift); a named key ("Enter",
    // "ArrowLeft") is matched exactly, as the old handlers did.
    const folded = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const typed = chord.physical ? (keyToken(event) ?? folded) : folded;
    return keys.some((k) => (k.length === 1 ? k.toLowerCase() : k) === typed);
};

/** Does `event` match this one chord? Exposed for the table test. */
export const chordMatches = (chord: Chord, event: KeyLike): boolean => {
    if (!keyMatches(chord, event)) return false;
    for (const m of chord.mods) if (!event[HELD[m]]) return false;
    for (const m of chord.forbid ?? []) if (event[HELD[m]]) return false;
    return true;
};

/** The chords that fire `id` now: the member's own one, else the defaults. */
export const effectiveChords = (
    id: ShortcutId,
    platform: Platform = currentPlatform()
): readonly Chord[] => {
    const own = getOverrides(platform)[id];
    const def: ShortcutDef = SHORTCUTS[id];
    return own ? [own] : def.keys[platform];
};

/** Does `event` trigger shortcut `id` on `platform` (default: the current one)? */
export const matchesShortcut = (
    id: ShortcutId,
    event: KeyLike,
    platform: Platform = currentPlatform()
): boolean =>
    !isRecording() && effectiveChords(id, platform).some((chord) => chordMatches(chord, event));

/** What a shortcut does inside a text field on `platform`. */
export const editablePolicy = (
    id: ShortcutId,
    platform: Platform = currentPlatform()
): EditablePolicy => {
    // A custom chord is a Ctrl+Cmd / Ctrl+Alt letter and follows the letter shortcuts' rule.
    if (getOverrides(platform)[id]) return LETTER_EDITABLE[platform];
    const policy: ShortcutDef["editable"] = SHORTCUTS[id].editable;
    return typeof policy === "string" ? policy : policy[platform];
};

/** Is the event's target a text field, where a plain-text shortcut must stay out of the way? */
export const isEditableTarget = (target: EventTarget | null): boolean => {
    const el = target as HTMLElement | null;
    return (
        !!el &&
        (!!el.matches?.("input, textarea, [contenteditable=true]") ||
            !!el.closest?.("[contenteditable=true]"))
    );
};

const MOD_LABEL: Record<Platform, Record<Modifier, string>> = {
    mac: { ctrl: "Ctrl", meta: "⌘", alt: "Alt", shift: "Shift" },
    other: { ctrl: "Ctrl", meta: "Win", alt: "Alt", shift: "Shift" },
};

const KEY_LABEL: Record<string, string> = {
    ArrowLeft: "←",
    ArrowRight: "→",
    ArrowUp: "↑",
    ArrowDown: "↓",
};

const keyLabel = (key: string | readonly string[]): string => {
    const keys = typeof key === "string" ? [key] : key;
    return keys.map((k) => KEY_LABEL[k] ?? (k.length === 1 ? k.toUpperCase() : k)).join(" / ");
};

/** The key caps of one chord, in the registry's modifier order. */
export const chordParts = (chord: Chord, platform: Platform = currentPlatform()): string[] => [
    ...chord.mods.map((m) => MOD_LABEL[platform][m]),
    keyLabel(chord.key),
];

/**
 * The printed parts of a chord shortcut, one per key cap: `["Ctrl", "⌘", "T"]`.
 * A gesture or pointer entry prints its `parts` when it has them; otherwise its text is
 * composed where it is shown (the cycle, the thread click).
 */
export const shortcutParts = (
    id: ShortcutId,
    platform: Platform = currentPlatform()
): string[] => {
    const def: ShortcutDef = SHORTCUTS[id];
    const chord = effectiveChords(id, platform)[0];
    return chord ? chordParts(chord, platform) : [...(def.parts ?? [])];
};

/** `shortcutParts` of the built-in keys, whatever the member chose (the landing page). */
export const defaultShortcutParts = (
    id: ShortcutId,
    platform: Platform = currentPlatform()
): string[] => {
    const def: ShortcutDef = SHORTCUTS[id];
    const chord = def.keys[platform][0];
    return chord ? chordParts(chord, platform) : [...(def.parts ?? [])];
};

/** The parts joined for a tooltip: `Ctrl+⌘+T`. */
export const shortcutText = (id: ShortcutId, platform: Platform = currentPlatform()): string =>
    shortcutParts(id, platform).join("+");

const ARIA_MOD: Record<Modifier, string> = {
    ctrl: "Control",
    meta: "Meta",
    alt: "Alt",
    shift: "Shift",
};

/** The current chord(s) of `id` in `aria-keyshortcuts` syntax: `Control+Meta+W`. */
export const ariaKeyShortcuts = (
    id: ShortcutId,
    platform: Platform = currentPlatform()
): string => {
    const chord = effectiveChords(id, platform)[0];
    if (!chord) return "";
    const keys = typeof chord.key === "string" ? [chord.key] : chord.key;
    return keys
        .map((k) =>
            [...chord.mods.map((m) => ARIA_MOD[m]), k.length === 1 ? k.toUpperCase() : k].join("+")
        )
        .join(" ");
};

/** The modifier that is held in the cycle gesture, and the key that is tapped. */
export const cycleKeys = (
    platform: Platform = currentPlatform()
): { hold: string; tap: string } => ({
    hold: platform === "mac" ? MOD_LABEL.mac.meta : MOD_LABEL.other.alt,
    tap: MOD_LABEL[platform].ctrl,
});

/** The modifier of the click-to-open-thread pointer shortcut. */
export const threadClickModifier = (platform: Platform = currentPlatform()): string =>
    platform === "mac" ? MOD_LABEL.mac.meta : MOD_LABEL.other.alt;

/** The text of a shortcut's label in `t`, or its id if a locale lacks it. */
export const shortcutLabel = (id: ShortcutId, t: ShortcutCatalog): string =>
    SHORTCUTS[id].label(t) ?? id;
