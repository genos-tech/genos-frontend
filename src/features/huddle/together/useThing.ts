/**
 * The title of a shared task or note, read with this person's own access (MIP-3966). The call
 * gave ids only; what the person cannot open has no title here.
 */
import { useEffect, useState } from "react";

import { entityRefToHref } from "../../../utils/entityHref";
import { loadSpecificNote } from "../../notes/common/services/loadSpecificNote";
import { loadSpecificTask } from "../../tasks/services/loadSpecificTask";
import { getTaskLoadFailure } from "../../tasks/services/taskLoadFailure";
import type { HuddleApp } from "../huddleApp";
import { huddleSession } from "../liveHuddles";
import { SharedThing, thingKey } from "./togetherApi";

export type ThingState =
    | { state: "loading" }
    | { state: "ready"; title: string; href: string }
    /** This person has no access to it, or it is gone. */
    | { state: "closed" }
    /** The server did not answer. */
    | { state: "failed" };

type LoadedNote = {
    error?: string;
    title?: string;
    ownerId?: string;
    projectId?: number;
    taskId?: number | null;
    chatType?: number;
    chatId?: string | number;
    threadId?: string | number | null;
};

const CHAT_SLUGS: Record<number, string> = { 1: "dm", 2: "gm", 3: "pm", 4: "mdm" };

const noteHref = (thing: SharedThing & { kind: "note" }, note: LoadedNote, userId: string) => {
    const noteId = String(thing.id);
    if (thing.noteType === 2) {
        return entityRefToHref({
            entityType: "note",
            noteKind: "task",
            projectId: String(note.projectId),
            taskId: note.taskId ? String(note.taskId) : "",
            noteId,
        });
    }
    if (thing.noteType === 3) {
        return entityRefToHref({
            entityType: "note",
            noteKind: "chat",
            chatType: CHAT_SLUGS[Number(note.chatType)] ?? "gm",
            chatId: String(note.chatId),
            threadId: String(note.threadId || "0"),
            noteId,
        });
    }
    const noteKind = !note.ownerId || note.ownerId === userId ? "my" : "shared";
    return entityRefToHref({ entityType: "note", noteKind, noteId });
};

export const loadThing = async (
    thing: SharedThing,
    myself: HuddleApp["myself"]
): Promise<ThingState> => {
    const token = huddleSession()?.accessToken ?? null;
    if (thing.kind === "task") {
        // Asked of the server, so that a copy kept here says nothing after access is gone.
        const [task] = await loadSpecificTask(myself, thing.projectId, thing.id, token, {
            forceRefresh: true,
        });
        if (!task) {
            return { state: getTaskLoadFailure(thing.id) === "refused" ? "closed" : "failed" };
        }
        const href = entityRefToHref({
            entityType: "task",
            projectId: String(thing.projectId),
            taskId: String(thing.id),
        });
        return { state: "ready", title: task.title ?? "", href };
    }
    const note: LoadedNote | undefined = await loadSpecificNote(
        myself,
        thing.noteType,
        thing.id,
        token,
        // The card says what cannot be opened.
        { quiet: true }
    );
    if (!note) return { state: "failed" };
    if (note.error) return { state: "closed" };
    return {
        state: "ready",
        title: note.title ?? "",
        href: noteHref(thing, note, huddleSession()?.userId ?? ""),
    };
};

export const useThing = (thing: SharedThing, myself: HuddleApp["myself"]) => {
    const key = `${myself.teamId}:${thingKey(thing)}`;
    const [loaded, setLoaded] = useState<{ key: string; value: ThingState } | null>(null);
    const [tries, setTries] = useState(0);
    useEffect(() => {
        let isOver = false;
        const done = (value: ThingState) => !isOver && setLoaded({ key, value });
        void loadThing(thing, myself).then(done, () => done({ state: "failed" }));
        return () => {
            isOver = true;
        };
        // The key names what is loaded: the objects are new on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, tries]);
    return {
        thing: loaded?.key === key ? loaded.value : ({ state: "loading" } as ThingState),
        retry: () => {
            setLoaded(null);
            setTries((n) => n + 1);
        },
    };
};
