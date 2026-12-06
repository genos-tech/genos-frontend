/**
 * A task link that opens its Activity tab at given history rows (MIP-2834, "See both changes" in
 * the Agent Activity tab): `/workspace/tasks/project/:p/task/:t?activity=<id>,<id>`. At most two
 * ids are read, and only plain numbers; anything else is ignored.
 */
export const parseActivityRows = (search: string): number[] => {
    const raw = new URLSearchParams(search).get("activity");
    if (!raw) return [];
    return raw
        .split(",")
        .slice(0, 2)
        .filter((part) => /^\d{1,15}$/.test(part))
        .map(Number);
};
