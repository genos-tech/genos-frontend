import { useCallback, useEffect, useRef } from "react";

import { replaceBlocksSafely } from "../../components/editors/safeBlocks";
import { hasSendableContent } from "../../components/editors/utils/messageBlocks";
import {
    draftClearings,
    readDraft,
    removeDraft,
    writeDraft,
} from "../../utils/editorDraftStorage";

/**
 * Per-context draft cache for BlockNote editors.
 *
 * - **Load**: when `cacheKey` transitions to a new value, read the
 *   stored draft and call `editor.replaceBlocks(editor.document, …)`.
 *   No draft → clear the editor (matches the previous "wipe on
 *   target change" behaviour each call site used to do inline).
 * - **Save**: debounced (~400 ms). A save still waiting is written at once when the
 *   editor moves to another draft, when it unmounts and when the page goes (`pagehide`),
 *   always under the draft the editor showed at the change (MIP-3978). A document with
 *   nothing in it (no text, chip, image or file: `hasSendableContent`) removes the key
 *   instead of writing an empty entry. It used to be `length <= 1`, true of every empty
 *   editor in BlockNote 0.49 (a real blank block at the end) but, since 0.57, also of a
 *   single typed line, so a one-line draft was never saved (MIP-1222).
 * - **Clear**: cancels any pending debounced save and synchronously
 *   removes the key. Call this from every send-success path.
 *
 * The `editor` parameter is `any` so the hook can be reused across
 * editors with different custom schemas without forcing the generic
 * machinery — call sites only need `document` + `replaceBlocks`.
 */

const SAVE_DEBOUNCE_MS = 400;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DraftEditor = any;

interface WaitingSave {
    key: string;
    doc: unknown[];
    /** `draftClearings()` at the change: not written once the drafts were cleared since. */
    clearings: number;
    timer: ReturnType<typeof setTimeout>;
}

interface UseEditorDraftResult {
    saveDraft: (doc: unknown[]) => void;
    clearDraft: () => void;
}

export const useEditorDraft = (
    editor: DraftEditor,
    cacheKey: string | null
): UseEditorDraftResult => {
    /** The draft the editor shows: every change in it belongs there. */
    const lastLoadedKeyRef = useRef<string | null>(null);
    const waitingRef = useRef<WaitingSave | null>(null);

    const dropWaiting = useCallback(() => {
        if (waitingRef.current) clearTimeout(waitingRef.current.timer);
        waitingRef.current = null;
    }, []);

    const writeWaiting = useCallback(() => {
        const waiting = waitingRef.current;
        if (!waiting) return;
        dropWaiting();
        const { key, doc, clearings } = waiting;
        if (draftClearings() !== clearings) return;
        if (!Array.isArray(doc) || !hasSendableContent(doc)) {
            removeDraft(key);
        } else {
            writeDraft(key, doc);
        }
    }, [dropWaiting]);

    useEffect(() => {
        if (!editor) return;
        if (lastLoadedKeyRef.current === cacheKey) return;
        // Before the next draft loads: that load is a change too, and takes the waiting place.
        writeWaiting();
        lastLoadedKeyRef.current = cacheKey;

        if (!cacheKey) return;

        const draft = readDraft(cacheKey);
        try {
            if (Array.isArray(draft) && draft.length > 0) {
                // A block the editor cannot build degrades to text; the rest of the draft stays.
                replaceBlocksSafely(editor, draft, "restoring the draft");
            } else {
                editor.replaceBlocks(editor.document, []);
            }
        } catch {
            // Stored shape no longer matches the current schema —
            // discard the stale draft so the user starts from blank
            // instead of looking at a crashed editor.
            removeDraft(cacheKey);
            try {
                editor.replaceBlocks(editor.document, []);
            } catch {
                // nothing else we can do; let the editor render its
                // own default empty state.
            }
        }
    }, [cacheKey, editor, writeWaiting]);

    useEffect(() => {
        window.addEventListener("pagehide", writeWaiting);
        return () => {
            window.removeEventListener("pagehide", writeWaiting);
            writeWaiting();
        };
    }, [writeWaiting]);

    const saveDraft = useCallback(
        (doc: unknown[]) => {
            const key = lastLoadedKeyRef.current;
            if (!key) return;
            dropWaiting();
            waitingRef.current = {
                key,
                doc,
                clearings: draftClearings(),
                timer: setTimeout(writeWaiting, SAVE_DEBOUNCE_MS),
            };
        },
        [dropWaiting, writeWaiting]
    );

    const clearDraft = useCallback(() => {
        dropWaiting();
        const key = lastLoadedKeyRef.current;
        if (!key) return;
        removeDraft(key);
    }, [dropWaiting]);

    return { saveDraft, clearDraft };
};
