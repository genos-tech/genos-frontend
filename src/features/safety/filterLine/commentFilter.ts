/**
 * The content filter for comments in a note or a task's text (MIP-3694). BlockNote writes them
 * through its thread store, so the store is where they are stopped: a refused comment throws, and
 * BlockNote then leaves the text in its box (the composer stays open, a reply is not emptied, an
 * edit stays an edit).
 *
 * The line is filed under the ids of the refused blocks: the store sees the body, not the box it
 * came from.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";

import { isSafetyOn } from "../safetySwitch";
import { checkText } from "./checkText";
import {
    clearFilterLine,
    getFilterLine,
    hasFilterLines,
    showFilterLine,
    subscribeFilterLines,
    type FilterLineState,
    type RefusedAction,
} from "./filterLineStore";

export class CommentRefusedError extends Error {
    name = "CommentRefusedError";
}

// BlockNote does not await its own Save, so the refusal above surfaces as an unhandled rejection.
// The person has their line; the console does not need a red error.
if (typeof window !== "undefined") {
    window.addEventListener("unhandledrejection", (event) => {
        if (event.reason instanceof CommentRefusedError) event.preventDefault();
    });
}

const placesOf = (body: unknown): string[] =>
    (Array.isArray(body) ? body : [])
        .map((block) => (block as { id?: unknown } | null)?.id)
        .filter((id): id is string => typeof id === "string" && id !== "")
        .map((id) => `comment-block:${id}`);

/* eslint-disable @typescript-eslint/no-explicit-any -- BlockNote's thread store, typed loosely */
interface TextWritingStore {
    createThread: (options: any) => Promise<any>;
    addComment: (options: any) => Promise<any>;
    updateComment: (options: any) => Promise<any>;
}

/** Puts the check in front of the three writes of a comment's text. Changes `store` itself. */
export const guardThreadStore = <S extends TextWritingStore>(
    store: S,
    auth: () => { accessToken: string | null; teamId: string }
): S => {
    const guard =
        <O>(
            write: (options: O) => Promise<any>,
            bodyOf: (options: O) => unknown,
            action: RefusedAction
        ) =>
        (options: O): Promise<any> => {
            // Off: the write goes through at once, exactly as before.
            if (!isSafetyOn()) return write.call(store, options);
            return (async () => {
                const body = bodyOf(options);
                const places = placesOf(body);
                clearFilterLine(...places);
                const { accessToken, teamId } = auth();
                const refusal = await checkText(accessToken, teamId, body);
                if (refusal) {
                    places.forEach((place) => showFilterLine(place, refusal, action));
                    throw new CommentRefusedError();
                }
                return write.call(store, options);
            })();
        };

    store.createThread = guard(store.createThread, (o: any) => o?.initialComment?.body, "send");
    store.addComment = guard(store.addComment, (o: any) => o?.comment?.body, "send");
    store.updateComment = guard(store.updateComment, (o: any) => o?.comment?.body, "save");
    return store;
};

/** The line of a comment's box, and what its changes do to it. */
export const useCommentFilterLine = (
    editor: any,
    editable: boolean
): { line: FilterLineState | undefined; onChange: () => void } => {
    const line = useSyncExternalStore(subscribeFilterLines, () => {
        // Every comment on screen is one of these editors: with no line anywhere, read nothing.
        if (!hasFilterLines()) return undefined;
        for (const place of placesOf(editor.document)) {
            const found = getFilterLine(place);
            if (found) return found;
        }
        return undefined;
    });

    // An edit that is cancelled takes its line with it.
    const wasEditable = useRef(editable);
    useEffect(() => {
        if (wasEditable.current && !editable) clearFilterLine(...placesOf(editor.document));
        wasEditable.current = editable;
    }, [editable, editor]);

    return {
        line: editable ? line : undefined,
        onChange: () => {
            if (line && editor.isEmpty) clearFilterLine(...placesOf(editor.document));
        },
    };
};
