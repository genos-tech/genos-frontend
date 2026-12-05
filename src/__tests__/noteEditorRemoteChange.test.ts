/**
 * MIP-2819: the note editor takes what arrives from the shared document for no one's edit, and
 * counts a pointer press (checkbox, drag handle, toolbar) as the person acting. The editor needs
 * a live collab server to run for real, so the wiring is read from its source.
 */
import { describe, expect, it } from "vitest";

import source from "../components/editors/genos/GenosNoteEditor.tsx?raw";
import hook from "../hooks/common/useCollaborativeBlockNote.ts?raw";

describe("GenosNoteEditor", () => {
    it("does not mark a change from the shared document as an edit", () => {
        expect(source).toContain("!isFromElsewhere(getChanges())");
    });

    it("does not mark the fallback seed as an edit", () => {
        expect(source).toContain("!seedingEditors.has(_editor)");
        expect(hook).toMatch(
            /seedingEditors\.add\(editor\)[\s\S]+seedingEditors\.delete\(editor\)/
        );
    });

    it("counts a pointer press as interaction", () => {
        expect(source).toMatch(
            /onPointerDownCapture=\{\(\) => \{\s*userInteractedRef\.current = true;/
        );
    });
});
