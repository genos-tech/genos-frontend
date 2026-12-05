/** True when an editor change came only from the shared document (an agent's write, another
 *  person, the first sync): it is not an edit by the person here (MIP-2806). A change with no
 *  block in it is not taken for one: missing a real edit is worse than one extra save. */
export const isFromElsewhere = (changes: readonly { source: { type: string } }[]): boolean =>
    changes.length > 0 && changes.every((change) => change.source.type === "yjs-remote");

/** Editors being filled with the stored copy right now (the fallback when the shared document
 *  cannot be had). That change is not the person's either, though it is a local one, and the
 *  copy can be older than what is stored (MIP-2819). */
export const seedingEditors = new WeakSet<object>();
