import { useCallback, useEffect, useSyncExternalStore } from "react";

import {
    createNoteTag,
    deleteNoteTag,
    loadNoteTagLinks,
    loadNoteTags,
    setNoteTags,
    updateNoteTag,
} from "./services/noteTags";

import { useAuth } from "../../../context/authState";
import { UserProps } from "../../../types/admin";
import { NoteTagLinkProps, NoteTagProps, NoteTagWithUsage } from "../../../types/notes";
import { toBackendNoteType } from "../common/utils/noteTypeAlias";

// MIP-3276: the team's note tags (the vocabulary) and which notes carry which (the links), kept
// in one small store so the header control, the manage dialog, the sidebar filter and the result
// rows read the same thing. It is the team's, not a note's: it loads once per team, and again when
// the notes' change tokens move (`refreshNoteTags`, wired in `buildChangeLoaderGroups`) or after
// this tab's own write.

type TagKey = string;

interface Snapshot {
    teamId: string | null;
    tags: readonly NoteTagWithUsage[];
    /** `"<backend type>:<note id>"` -> tag ids. A note with no tags has no entry. */
    links: ReadonlyMap<TagKey, readonly number[]>;
    loaded: boolean;
}

const NO_IDS: readonly number[] = [];

const resolvedCache = new WeakMap<object, Map<TagKey, NoteTagWithUsage[]>>();

const EMPTY: Snapshot = { teamId: null, tags: [], links: new Map(), loaded: false };

let snapshot: Snapshot = EMPTY;
const listeners = new Set<() => void>();

const publish = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const getSnapshot = () => snapshot;

/** The key a note is stored under: Shared (4) and Team (8) are the personal family. */
export const noteTagKey = (noteType: number, noteId: number): TagKey =>
    `${toBackendNoteType(noteType)}:${noteId}`;

const linksToMap = (rows: readonly NoteTagLinkProps[]): Map<TagKey, readonly number[]> => {
    const map = new Map<TagKey, readonly number[]>();
    for (const row of rows) {
        if (row.tagIds.length) map.set(noteTagKey(row.noteType, row.noteId), row.tagIds);
    }
    return map;
};

// One read at a time: three change tokens can move together, and each would run this.
let inFlight: Promise<boolean> | null = null;
let inFlightTeam: string | null = null;

/** Read the vocabulary and the links again. `false` when the read failed (the store is kept). */
export const refreshNoteTags = (
    myself: UserProps | null | undefined,
    accessToken: string | null
): Promise<boolean> => {
    const teamId = myself?.teamId ?? null;
    if (!myself || !teamId || !accessToken) return Promise.resolve(true);
    if (inFlight && inFlightTeam === teamId) return inFlight;
    inFlightTeam = teamId;
    const run = (async () => {
        const [tags, links] = await Promise.all([
            loadNoteTags(myself, accessToken),
            loadNoteTagLinks(myself, accessToken),
        ]);
        // A read that was for another team is not this team's.
        if (inFlightTeam !== teamId) return true;
        if (!tags || !links) return false;
        publish({ teamId, tags, links: linksToMap(links), loaded: true });
        return true;
    })();
    inFlight = run;
    void run.finally(() => {
        if (inFlight === run) {
            inFlight = null;
            inFlightTeam = null;
        }
    });
    return run;
};

/** The change-feed loader: a team whose tags were never read has nothing to go stale. */
export const refreshNoteTagsIfLoaded = (
    myself: UserProps | null | undefined,
    accessToken: string | null
): Promise<boolean> =>
    snapshot.loaded && snapshot.teamId === (myself?.teamId ?? null)
        ? refreshNoteTags(myself, accessToken)
        : Promise.resolve(true);

/** Forget everything (a sign-out, a team switch, a test). */
export const resetNoteTags = () => {
    inFlight = null;
    inFlightTeam = null;
    publish(EMPTY);
};

const current = (teamId: string | null | undefined): Snapshot =>
    snapshot.teamId === teamId ? snapshot : EMPTY;

/** One array per note while nothing changed, so a memoized row is not re-rendered for nothing. */
const tagsOfNote = (snap: Snapshot, key: TagKey): NoteTagWithUsage[] => {
    let cache = resolvedCache.get(snap);
    if (!cache) resolvedCache.set(snap, (cache = new Map()));
    let tags = cache.get(key);
    if (!tags) cache.set(key, (tags = resolve(snap, snap.links.get(key))));
    return tags;
};

/** What `tagIds` name, in vocabulary order. */
const resolve = (snap: Snapshot, tagIds: readonly number[] | undefined): NoteTagWithUsage[] =>
    tagIds?.length ? snap.tags.filter((tag) => tagIds.includes(tag.tagId)) : [];

/**
 * The tags one note carries, for a row that lists many notes (the sidebar, a task's Notes tab):
 * each row reads the store itself, so no list has to thread a lookup down to its rows. The store
 * holds one team at a time and a row only ever shows that team's notes, so it needs no team.
 * Mounting `useNoteTags` somewhere on the page is what loads the store.
 */
export const useNoteRowTags = (noteType: number, noteId: number): readonly NoteTagWithUsage[] => {
    const snap = useSyncExternalStore(subscribe, getSnapshot);
    return tagsOfNote(snap, noteTagKey(noteType, noteId));
};

export interface NoteTagsApi {
    tags: readonly NoteTagWithUsage[];
    loaded: boolean;
    /** The tags one note carries (stable while nothing changed). */
    tagsOf: (noteType: number, noteId: number) => NoteTagWithUsage[];
    /** Ids only: what the sidebar filter compares. */
    tagIdsOf: (noteType: number, noteId: number) => readonly number[];
    /** Replace a note's tags. Optimistic; the old ones come back when the server refused. */
    setTags: (noteType: number, noteId: number, tagIds: number[]) => Promise<boolean>;
    createTag: (input: {
        name: string;
        color?: string;
        textColor?: string;
    }) => Promise<NoteTagProps | undefined>;
    updateTag: (
        tagId: number,
        changes: { name?: string; color?: string; textColor?: string }
    ) => Promise<NoteTagProps | undefined>;
    deleteTag: (tagId: number) => Promise<boolean>;
}

/**
 * The note tags of the team `myself` is in. Mounting it reads them once per team; it re-reads
 * after any write of its own.
 */
export const useNoteTags = (myself: UserProps | null | undefined): NoteTagsApi => {
    const { accessToken } = useAuth();
    const teamId = myself?.teamId ?? null;
    useSyncExternalStore(subscribe, getSnapshot);
    const snap = current(teamId);

    useEffect(() => {
        if (teamId && snapshot.teamId !== teamId) void refreshNoteTags(myself, accessToken);
    }, [teamId, myself, accessToken]);

    const reload = useCallback(() => refreshNoteTags(myself, accessToken), [myself, accessToken]);

    const tagsOf = useCallback(
        (noteType: number, noteId: number) => tagsOfNote(snap, noteTagKey(noteType, noteId)),
        [snap]
    );
    const tagIdsOf = useCallback(
        (noteType: number, noteId: number) =>
            snap.links.get(noteTagKey(noteType, noteId)) ?? NO_IDS,
        [snap]
    );

    const setTags = useCallback(
        async (noteType: number, noteId: number, tagIds: number[]) => {
            if (!myself) return false;
            const key = noteTagKey(noteType, noteId);
            const before = snapshot;
            const links = new Map(before.links);
            if (tagIds.length) links.set(key, tagIds);
            else links.delete(key);
            publish({ ...before, links });
            const saved = await setNoteTags(myself, { noteType, noteId }, tagIds, accessToken);
            if (!saved) {
                // Only this note goes back: another write may have landed meanwhile.
                const back = new Map(snapshot.links);
                const old = before.links.get(key);
                if (old) back.set(key, old);
                else back.delete(key);
                publish({ ...snapshot, links: back });
                return false;
            }
            void reload();
            return true;
        },
        [myself, accessToken, reload]
    );

    const createTag = useCallback(
        async (input: { name: string; color?: string; textColor?: string }) => {
            if (!myself) return undefined;
            const tag = await createNoteTag(myself, input, accessToken);
            if (tag) await reload();
            return tag;
        },
        [myself, accessToken, reload]
    );

    const updateTag = useCallback(
        async (tagId: number, changes: { name?: string; color?: string; textColor?: string }) => {
            if (!myself) return undefined;
            const tag = await updateNoteTag(myself, tagId, changes, accessToken);
            if (tag) await reload();
            return tag;
        },
        [myself, accessToken, reload]
    );

    const deleteTag = useCallback(
        async (tagId: number) => {
            if (!myself) return false;
            const ok = await deleteNoteTag(myself, tagId, accessToken);
            if (ok) await reload();
            return ok;
        },
        [myself, accessToken, reload]
    );

    return {
        tags: snap.tags,
        loaded: snap.loaded,
        tagsOf,
        tagIdsOf,
        setTags,
        createTag,
        updateTag,
        deleteTag,
    };
};
