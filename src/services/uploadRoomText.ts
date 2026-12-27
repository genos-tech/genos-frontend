import { getMessages } from "../i18n";
import { uploadRoomKind, withNoRoom } from "./uploadRoom";

/** The sentence for an upload there is no room for, for a caller that shows the reason in its own place. */
export const uploadRoomText = (data: unknown): string | null => {
    const kind = uploadRoomKind(data);
    return kind && getMessages().app.snackbar[kind];
};

/** An error that says it (`isNoRoom`), or `null` when the upload was refused for anything else. */
export const noRoomError = (data: unknown): Error | null => {
    const text = uploadRoomText(data);
    return text === null ? null : withNoRoom(new Error(text), data);
};
