/**
 * An upload the server refused because there is no room for it (MIP-4075): the person's own storage,
 * which the plan limits, or the disk as a whole. `origin/views/utils/upload_limits.check_upload_room`
 * on the server says which. Each has its own sentence in `t.app.snackbar`, because what to do next
 * differs: delete something, wait some days, or just try later.
 *
 * No translations in here: the data workers load it with `api.ts` (`uploadRoomText` has them).
 */
export type UploadRoomKind = "uploadStorageFull" | "uploadStorageDeleted" | "uploadsPaused";

/** `data` is the body of a failed upload; `null` when it was refused for anything else. */
export const uploadRoomKind = (data: unknown): UploadRoomKind | null => {
    if (typeof data !== "object" || data === null) return null;
    const { category, code } = data as { category?: unknown; code?: unknown };
    if (category === "upload_storage") return "uploadStorageFull";
    if (category === "upload_storage_deleted") return "uploadStorageDeleted";
    return code === "storage_full" ? "uploadsPaused" : null;
};

const noRoomErrors = new WeakSet<object>();

/** Marks the error about to be thrown when `data` says there is no room, for `isNoRoom`. */
export const withNoRoom = <E extends object>(error: E, data: unknown): E => {
    if (uploadRoomKind(data)) noRoomErrors.add(error);
    return error;
};

/** Was the upload that failed with `error` refused because there is no room for it? */
export const isNoRoom = (error: unknown): boolean =>
    typeof error === "object" && error !== null && noRoomErrors.has(error);
