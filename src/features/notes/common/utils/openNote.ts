import type { NoteTab } from "../../../../hooks/notes/useNoteTabs";
import { noteTypeFromBucket } from "./noteTypeAlias";

/** What the sidebar needs to know of the open tab. */
export type OpenNoteTab = Pick<NoteTab, "kind" | "noteId"> & {
    bucket?: "my" | "shared" | "team";
};

/**
 * Is the note a sidebar row stands for the one that is open? (MIP-1429)
 *
 * The answer comes from the ACTIVE TAB, the one place that knows which note is on screen.
 * Rows used to ask `currentNoteType === their type && their id === current<Kind>Note`. But
 * `currentNoteType` is also set by clicking a section header, so clicking "Task Notes" while a
 * My note was open un-tinted that note's rows (measured in a browser): nothing looked open,
 * though the note was still in the pane.
 *
 * `noteType` is the row's sidebar bucket: 1 my, 4 shared, 8 team (all personal notes), 2 task,
 * 3 chat. A personal note is open "in" the bucket its tab was opened from, so the same note
 * listed under two buckets lights up only where the user opened it.
 */
export const isNoteOpen = (
    activeTab: OpenNoteTab | null | undefined,
    noteType: number,
    noteId: number
): boolean => {
    if (!activeTab || activeTab.noteId !== noteId) return false;
    if (activeTab.kind === "my") return noteTypeFromBucket(activeTab.bucket ?? "my") === noteType;
    return (activeTab.kind === "task" ? 2 : 3) === noteType;
};

/**
 * The sidebar section that lists the tab's note: 1 my, 4 shared, 8 team, 2 task, 3 chat (MIP-3418).
 *
 * Nearly always the tab's own kind and bucket. Two cases need the lists: a tab saved before buckets
 * existed, and a team note in a folder another team lent us, whose row hangs under Shared.
 */
export const sectionOfTab = (
    tab: OpenNoteTab,
    lists?: {
        isShared: (noteId: number) => boolean;
        isInGuestFolder: (noteId: number) => boolean;
    }
): number => {
    if (tab.kind === "task") return 2;
    if (tab.kind === "chat") return 3;
    if (!tab.bucket) return lists?.isShared(tab.noteId) ? 4 : 1;
    if (tab.bucket === "team" && lists?.isInGuestFolder(tab.noteId)) return 4;
    return noteTypeFromBucket(tab.bucket);
};
