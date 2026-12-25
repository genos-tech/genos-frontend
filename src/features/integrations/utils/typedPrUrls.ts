import { extractPrUrlsFromBlocks } from "./extractPrUrls";

// Which pull request addresses this person wrote into a task's description themselves, in this
// window. A description also holds what others wrote, and GitHub is asked about a link with the
// GitHub access of whoever has the task open: what it answers may be stored in the task, where
// everybody reads it, only for a link that person put there.

type Change = {
    type: string;
    block: unknown;
    prevBlock?: unknown;
};

const typedByTask = new Map<number, Set<string>>();

/** Note the addresses that `changes`, this person's own edit, added to the task's description. */
export const noteTypedPrUrls = (taskId: number, changes: readonly Change[]): void => {
    const had: unknown[] = [];
    const has: unknown[] = [];
    for (const change of changes) {
        if (change.type === "delete") had.push(change.block);
        else has.push(change.block);
        if (change.prevBlock) had.push(change.prevBlock);
    }
    const urls = extractPrUrlsFromBlocks(has);
    if (urls.length === 0) return;
    // Splitting or moving a block moves the addresses in it: those were there already.
    const before = new Set(extractPrUrlsFromBlocks(had));
    const typed = typedByTask.get(taskId) ?? new Set<string>();
    for (const url of urls) if (!before.has(url)) typed.add(url);
    if (typed.size > 0) typedByTask.set(taskId, typed);
};

export const wasTypedHere = (taskId: number | undefined, url: string): boolean =>
    taskId !== undefined && (typedByTask.get(taskId)?.has(url) ?? false);
