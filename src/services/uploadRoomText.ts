import { getMessages } from "../i18n";
import { uploadRoomKind } from "./uploadRoom";

/** The sentence for an upload there is no room for, for a caller that shows the reason in its own place. */
export const uploadRoomText = (data: unknown): string | null => {
    const kind = uploadRoomKind(data);
    return kind && getMessages().app.snackbar[kind];
};
