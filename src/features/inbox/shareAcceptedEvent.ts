// A share from another team, accepted on its Inbox card. The answer goes over HTTP from the card,
// and no socket event tells this browser what the person can now open, so the card says it here and
// `App` reads the one list that changed (MIP-3240). Same window-event shape as
// `PROJECT_DELETED_EVENT`: the card has no path to the hooks that own the lists.

export const SHARE_ACCEPTED_EVENT = "inbox:share-accepted";

export type SharedObjectType = "channel" | "project" | "note_folder";

export interface ShareAcceptedDetail {
    objectType: SharedObjectType;
}

const OBJECT_TYPES: readonly string[] = ["channel", "project", "note_folder"];

export const announceShareAccepted = (objectType: unknown): void => {
    if (typeof objectType !== "string" || !OBJECT_TYPES.includes(objectType)) return;
    window.dispatchEvent(
        new CustomEvent<ShareAcceptedDetail>(SHARE_ACCEPTED_EVENT, {
            detail: { objectType: objectType as SharedObjectType },
        })
    );
};
