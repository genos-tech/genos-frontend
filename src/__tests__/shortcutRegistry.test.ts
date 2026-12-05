/**
 * The shortcut registry (MIP-1275).
 *
 * 1. BEHAVIOUR: the migrated handlers must match exactly what their old `if`s
 *    matched. The old predicates are copied below, as they were, and compared with
 *    the registry over every combination of the four modifiers, on both
 *    platforms, for the keys that matter. If the registry drifts, one of these
 *    32+ cells flips.
 * 2. COVERAGE: every shortcut has a label in all seven locales, read from the raw
 *    per-locale catalogs. Non-English catalogs are `DeepPartial<Messages>` and fall
 *    back to English, so a test against the merged catalog would always pass.
 * 3. NO SILENT CLASHES: no two shortcuts share keys in the same scope, and every
 *    overlap across scopes (or with a chord the editor binds itself) is named here.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import {
    chordMatches,
    cycleKeys,
    editablePolicy,
    EDITOR_CHORDS,
    isEditableTarget,
    matchesShortcut,
    SHORTCUT_IDS,
    shortcutParts,
    SHORTCUTS,
    shortcutText,
    threadClickModifier,
    type Chord,
    type KeyLike,
    type Platform,
    type ShortcutId,
} from "../shortcuts";

const CATALOGS = { en, ja, zh, es, fr, hi, ar } as const;
const PLATFORMS: Platform[] = ["mac", "other"];

/** Every combination of ctrl / meta / alt / shift. */
const COMBOS: Array<Required<Pick<KeyLike, "ctrlKey" | "metaKey" | "altKey" | "shiftKey">>> = [];
for (let n = 0; n < 16; n++) {
    COMBOS.push({
        ctrlKey: !!(n & 1),
        metaKey: !!(n & 2),
        altKey: !!(n & 4),
        shiftKey: !!(n & 8),
    });
}

/** The predicates the handlers used before the registry, copied verbatim in meaning. */
const LEGACY: Record<string, (e: Required<Omit<KeyLike, "code">>, mac: boolean) => boolean> = {
    letter: (e, mac) => {
        // useGlobalServiceShortcut: lettersModifiersOk && key.toLowerCase() === x
        const ok = mac ? e.ctrlKey && e.metaKey && !e.altKey : e.ctrlKey && e.altKey && !e.metaKey;
        return ok;
    },
    spotlight: (e, mac) => e.key.toLowerCase() === "k" && (mac ? e.metaKey : e.ctrlKey),
    chatArrows: (e, mac) => {
        // ChatSidebar / ChatList: holdHeld && shift && !wrong && !ctrl
        const holdHeld = mac ? e.metaKey : e.altKey;
        const wrong = mac ? e.altKey : e.metaKey;
        return !(!holdHeld || !e.shiftKey || wrong || e.ctrlKey);
    },
    createTask: (e, mac) => e.key === "Enter" && (mac ? e.metaKey : e.ctrlKey),
    send: (e) => e.key === "Enter" && (e.metaKey || e.ctrlKey),
};

const LETTERS: Array<[ShortcutId, string]> = [
    ["global.tasksNew", "t"],
    ["global.notesNew", "n"],
    ["global.calendar", "c"],
    ["global.meetClipboard", "m"],
    ["global.history", "h"],
    ["global.taskGraph", "g"],
    ["global.todo", "x"],
];

const event = (key: string, mods: (typeof COMBOS)[number]): Required<Omit<KeyLike, "code">> => ({
    key,
    ...mods,
});

describe("registry matches what the old handlers matched", () => {
    it.each(PLATFORMS)(
        "the seven letter shortcuts, every modifier combination (%s)",
        (platform) => {
            for (const [id, letter] of LETTERS) {
                for (const mods of COMBOS) {
                    for (const key of [letter, letter.toUpperCase(), "x", "Enter", "Control"]) {
                        const e = event(key, mods);
                        const old =
                            key.toLowerCase() === letter && LEGACY.letter(e, platform === "mac");
                        expect(
                            matchesShortcut(id, e, platform),
                            `${id} ${platform} ${JSON.stringify(e)}`
                        ).toBe(old);
                    }
                }
            }
        }
    );

    it.each(PLATFORMS)("Cmd/Ctrl+K opens Spotlight, ignoring other modifiers (%s)", (platform) => {
        for (const mods of COMBOS) {
            for (const key of ["k", "K", "j", "Enter"]) {
                const e = event(key, mods);
                expect(matchesShortcut("global.spotlight", e, platform)).toBe(
                    LEGACY.spotlight(e, platform === "mac")
                );
            }
        }
    });

    it.each(PLATFORMS)("chat tab / list arrows (%s)", (platform) => {
        const tab: ShortcutId = "chat.switchTab";
        const list: ShortcutId = "chat.moveSelection";
        for (const mods of COMBOS) {
            for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", "a"]) {
                const e = event(key, mods);
                const chord = LEGACY.chatArrows(e, platform === "mac");
                expect(matchesShortcut(tab, e, platform)).toBe(
                    chord && (key === "ArrowLeft" || key === "ArrowRight")
                );
                expect(matchesShortcut(list, e, platform)).toBe(
                    chord && (key === "ArrowUp" || key === "ArrowDown")
                );
            }
        }
    });

    it.each(PLATFORMS)(
        "create-task submit is Cmd on Mac, Ctrl elsewhere only (%s)",
        (platform) => {
            for (const mods of COMBOS) {
                for (const key of ["Enter", "enter", "a", "Tab"]) {
                    const e = event(key, mods);
                    expect(matchesShortcut("taskCreate.submit", e, platform)).toBe(
                        LEGACY.createTask(e, platform === "mac")
                    );
                }
            }
        }
    );

    it.each(PLATFORMS)("composer send is Cmd OR Ctrl+Enter on both platforms (%s)", (platform) => {
        for (const mods of COMBOS) {
            for (const key of ["Enter", "a", " "]) {
                const e = event(key, mods);
                expect(matchesShortcut("composer.send", e, platform)).toBe(LEGACY.send(e, true));
            }
        }
    });

    it("a gesture and a pointer entry never match a keydown", () => {
        for (const id of SHORTCUT_IDS) {
            if (SHORTCUTS[id].kind === "chord") continue;
            for (const platform of PLATFORMS) {
                expect(SHORTCUTS[id].keys[platform]).toHaveLength(0);
                for (const mods of COMBOS) {
                    expect(matchesShortcut(id, event("Control", mods), platform)).toBe(false);
                }
            }
        }
    });
});

describe("global.undo matches what useUndoableAction's own check matched (MIP-1313)", () => {
    // The predicate that listener used before it asked the registry, copied as it was.
    const oldPredicate = (e: KeyLike) =>
        !e.shiftKey && !e.altKey && !!(e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z";

    it.each(PLATFORMS)("every modifier combination, upper and lower case (%s)", (platform) => {
        for (const key of ["z", "Z", "y", "Enter"]) {
            for (let bits = 0; bits < 16; bits++) {
                const e: KeyLike = {
                    key,
                    ctrlKey: !!(bits & 1),
                    metaKey: !!(bits & 2),
                    altKey: !!(bits & 4),
                    shiftKey: !!(bits & 8),
                };
                expect(matchesShortcut("global.undo", e, platform), `${key} ${bits}`).toBe(
                    oldPredicate(e)
                );
            }
        }
    });

    it("prints Cmd+Z on Mac and Ctrl+Z elsewhere", () => {
        expect(shortcutText("global.undo", "mac")).toBe("⌘+Z");
        expect(shortcutText("global.undo", "other")).toBe("Ctrl+Z");
    });
});

describe("editable-target policy", () => {
    const LETTERS: ShortcutId[] = [
        "global.tasksNew",
        "global.notesNew",
        "global.calendar",
        "global.meetClipboard",
        "global.history",
        "global.taskGraph",
        "global.todo",
        // a letter too (MIP-2708); the note-tab arrows are not: AltGr+arrow types nothing
        "notes.closeTab",
    ];
    const skipping = (platform: Platform) =>
        SHORTCUT_IDS.filter((id) => editablePolicy(id, platform) === "skip").sort();

    // The two chat arrows and undo (MIP-1313) keep out of text fields on both platforms.
    const EVERYWHERE: ShortcutId[] = [
        "chat.moveSelection",
        "chat.switchTab",
        "global.undo",
        // a bare "/" is a character in a text field (MIP-1431)
        "notes.filter",
    ].sort() as ShortcutId[];

    it('on Mac only the two chat arrow shortcuts, undo and the bare "/" keep out of text fields; everything else fires', () => {
        expect(skipping("mac")).toEqual(EVERYWHERE);
    });

    it("on Windows and Linux the Ctrl+Alt letter chords keep out of editors too (MIP-1311)", () => {
        expect(skipping("other")).toEqual([...EVERYWHERE, ...LETTERS].sort());
    });

    it("the Ctrl+Alt letter that BlockNote also binds is among them, and Mac stays allowed", () => {
        expect(editablePolicy("global.calendar", "other")).toBe("skip");
        expect(editablePolicy("global.calendar", "mac")).toBe("allow");
        for (const ec of EDITOR_CHORDS.filter((c) => c.platform === "other")) {
            const clash = SHORTCUT_IDS.filter(
                (id) =>
                    SHORTCUTS[id].keys.other.some((c) =>
                        sig(c).some((x) => sig(ec.chord).includes(x))
                    ) && editablePolicy(id, "other") !== "skip"
            );
            // Only Spotlight (Ctrl+K) still shares keys with an editor chord, by design: it claims
            // them (MIP-1310). No Ctrl+Alt letter overlaps an editor chord unskipped.
            expect(clash).toEqual(ec.id === "blocknote.link" ? ["global.spotlight"] : []);
        }
    });
});

describe("printed text", () => {
    it("is Ctrl+Cmd on Mac and Ctrl+Alt elsewhere, in the same order everywhere", () => {
        expect(shortcutText("global.tasksNew", "mac")).toBe("Ctrl+⌘+T");
        expect(shortcutText("global.tasksNew", "other")).toBe("Ctrl+Alt+T");
        expect(shortcutParts("global.calendar", "other")).toEqual(["Ctrl", "Alt", "C"]);
    });

    it("prints the single key caps of the other shortcuts", () => {
        expect(shortcutParts("global.spotlight", "mac")).toEqual(["⌘", "K"]);
        expect(shortcutParts("global.spotlight", "other")).toEqual(["Ctrl", "K"]);
        expect(shortcutParts("chat.switchTab", "mac")).toEqual(["⌘", "Shift", "← / →"]);
        expect(shortcutParts("chat.moveSelection", "other")).toEqual(["Alt", "Shift", "↑ / ↓"]);
        expect(shortcutText("composer.send", "mac")).toBe("⌘+Enter");
        expect(shortcutText("composer.send", "other")).toBe("Ctrl+Enter");
        expect(shortcutText("taskCreate.submit", "other")).toBe("Ctrl+Enter");
    });

    it("the cycle gesture is hold Cmd / hold Alt, then tap Ctrl (never the reverse)", () => {
        expect(cycleKeys("mac")).toEqual({ hold: "⌘", tap: "Ctrl" });
        expect(cycleKeys("other")).toEqual({ hold: "Alt", tap: "Ctrl" });
        expect(threadClickModifier("mac")).toBe("⌘");
        expect(threadClickModifier("other")).toBe("Alt");
    });
});

describe("every shortcut is labelled in all seven locales", () => {
    it.each(Object.entries(CATALOGS))("%s has a label for each registry entry", (locale, cat) => {
        for (const id of SHORTCUT_IDS) {
            const label = SHORTCUTS[id].label(cat);
            expect(typeof label, `${locale} ${id}`).toBe("string");
            expect((label as string).trim().length, `${locale} ${id}`).toBeGreaterThan(0);
        }
    });

    it.each(Object.entries(CATALOGS))("%s has the group copy for every group", (locale, cat) => {
        for (const group of new Set(SHORTCUT_IDS.map((id) => SHORTCUTS[id].group))) {
            const copy = cat.settings?.shortcuts?.[group];
            expect(copy?.title, `${locale} ${group}`).toBeTruthy();
            expect(copy?.description, `${locale} ${group}`).toBeTruthy();
        }
    });

    it.each(Object.entries(CATALOGS))(
        "%s keeps the placeholders the code fills in (a translator dropping one prints the wrong key)",
        (locale, cat) => {
            const need = (text: string | undefined, token: string, where: string) =>
                expect(text ?? "", `${locale} ${where}`).toContain(token);
            const cycle = cat.settings?.shortcuts?.global?.cycleCombo;
            need(cycle?.hold, "{key}", "cycleCombo.hold");
            need(cycle?.release, "{key}", "cycleCombo.release");
            const tips = cat.sidebar?.tooltips;
            need(tips?.switchService, "{hold}", "switchService");
            need(tips?.switchService, "{tap}", "switchService");
            for (const k of [
                "spotlightShortcut",
                "tasksShortcut",
                "notesShortcut",
                "historyShortcut",
                "todoShortcut",
            ] as const) {
                const value = tips?.[k];
                // A locale may leave a tooltip to the English fallback (zh does for two);
                // when it has its own, it must still be a template.
                if (value !== undefined) need(value, "{shortcut}", k);
            }
        }
    );
});

/** A chord as comparable text: sorted modifiers + lowercased key(s). */
const sig = (chord: Chord): string[] => {
    const keys = typeof chord.key === "string" ? [chord.key] : [...chord.key];
    const mods = [...chord.mods].sort().join("+");
    return keys.map((k) => `${mods}+${k.toLowerCase()}`);
};

describe("no silent clashes", () => {
    const chordsOf = (id: ShortcutId, platform: Platform) =>
        SHORTCUTS[id].keys[platform].flatMap(sig);

    it.each(PLATFORMS)("no two shortcuts share keys in the same scope (%s)", (platform) => {
        const seen = new Map<string, ShortcutId>();
        for (const id of SHORTCUT_IDS) {
            for (const s of chordsOf(id, platform)) {
                const key = `${SHORTCUTS[id].scope}|${s}`;
                const other = seen.get(key);
                expect(
                    other,
                    `${id} and ${other} share ${s} in scope ${SHORTCUTS[id].scope}`
                ).toBeUndefined();
                seen.set(key, id);
            }
        }
    });

    /**
     * Same keys, different scope. A NEW one fails this test until someone reads the inventory
     * and lists it. None is left: Cmd/Ctrl+Enter is shared by `composer.send` and
     * `taskCreate.submit`, but the latter is `contained` (it fires only inside its own form,
     * MIP-1312), so the pair is skipped below instead of listed.
     */
    const KNOWN_OVERLAPS = new Set<string>();

    const hasContained = (id: ShortcutId) => "contained" in SHORTCUTS[id];

    it("the one shortcut that shares Cmd/Ctrl+Enter with the composer is contained", () => {
        expect(hasContained("taskCreate.submit")).toBe(true);
        expect(hasContained("composer.send")).toBe(false);
    });

    it.each(PLATFORMS)("every cross-scope overlap is a known one (%s)", (platform) => {
        const found = new Set<string>();
        for (const a of SHORTCUT_IDS) {
            for (const b of SHORTCUT_IDS) {
                if (a >= b || SHORTCUTS[a].scope === SHORTCUTS[b].scope) continue;
                if (hasContained(a) || hasContained(b)) continue;
                const sa = new Set(chordsOf(a, platform));
                if (chordsOf(b, platform).some((s) => sa.has(s))) found.add(`${a}|${b}`);
            }
        }
        expect([...found].sort()).toEqual([...KNOWN_OVERLAPS].sort());
    });

    /**
     * Chords the rich-text editor binds itself. Both run for one keypress (nothing checks
     * `defaultPrevented`). Each overlap is settled one of two ways, so none is left to list:
     * Cmd/Ctrl+K by a claim (Spotlight wins and BlockNote's link popover never sees the key,
     * MIP-1310), and a shortcut that SKIPS editors on that platform never fires inside one, so
     * it cannot clash: that is how Windows Ctrl+Alt+C (calendar + code block) is settled (MIP-1311).
     */
    const KNOWN_EDITOR_OVERLAPS: Record<Platform, string[]> = {
        mac: [],
        other: [],
    };

    it("Spotlight claims Cmd/Ctrl+K from the editor (the only claim)", () => {
        const claiming = SHORTCUT_IDS.filter((id) => "claimsEditor" in SHORTCUTS[id]);
        expect(claiming).toEqual(["global.spotlight"]);
    });

    it.each(PLATFORMS)("every overlap with an editor chord is a known one (%s)", (platform) => {
        const found: string[] = [];
        for (const id of SHORTCUT_IDS) {
            if ("claimsEditor" in SHORTCUTS[id]) continue;
            if (editablePolicy(id, platform) === "skip") continue;
            const mine = new Set(chordsOf(id, platform));
            for (const ec of EDITOR_CHORDS.filter((c) => c.platform === platform)) {
                if (sig(ec.chord).some((s) => mine.has(s))) found.push(`${id}|${ec.id}`);
            }
        }
        expect(found.sort()).toEqual(KNOWN_EDITOR_OVERLAPS[platform].sort());
    });
});

describe("chordMatches", () => {
    it("treats a modifier in neither list as ignored", () => {
        const chord: Chord = { key: "k", mods: ["meta"] };
        expect(chordMatches(chord, { key: "k", metaKey: true, shiftKey: true })).toBe(true);
        expect(chordMatches(chord, { key: "k", metaKey: false })).toBe(false);
    });

    it("a forbidden modifier blocks the match", () => {
        const chord: Chord = { key: "t", mods: ["ctrl", "meta"], forbid: ["alt"] };
        expect(chordMatches(chord, { key: "t", ctrlKey: true, metaKey: true })).toBe(true);
        expect(chordMatches(chord, { key: "t", ctrlKey: true, metaKey: true, altKey: true })).toBe(
            false
        );
    });
});

describe("isEditableTarget", () => {
    it("is true for inputs, textareas and anything inside contenteditable", () => {
        const input = document.createElement("input");
        const area = document.createElement("textarea");
        const host = document.createElement("div");
        host.setAttribute("contenteditable", "true");
        const inner = document.createElement("span");
        host.appendChild(inner);
        const plain = document.createElement("button");
        expect(isEditableTarget(input)).toBe(true);
        expect(isEditableTarget(area)).toBe(true);
        expect(isEditableTarget(host)).toBe(true);
        expect(isEditableTarget(inner)).toBe(true);
        expect(isEditableTarget(plain)).toBe(false);
        expect(isEditableTarget(null)).toBe(false);
    });
});
