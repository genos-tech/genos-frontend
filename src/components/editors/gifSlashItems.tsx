import { DefaultReactSuggestionItem } from "@blocknote/react";
import GifBoxOutlinedIcon from "@mui/icons-material/GifBoxOutlined";
import VideoCameraFrontRoundedIcon from "@mui/icons-material/VideoCameraFrontRounded";

import { getMessages } from "../../i18n";

// "/gif" slash-menu entry. The toolbar button only appears on text
// selection (notes/task body) or isn't discoverable (mobile), so the
// slash menu is the always-available path to the GIF picker. BlockNote
// removes the typed "/gif" text itself when the item is clicked.
export const gifSlashMenuItem = (
    setShowGifPicker: (value: boolean) => void,
    mediaGroup?: string
): DefaultReactSuggestionItem => {
    const copy = getMessages().common.editor;
    return {
        title: copy.gif,
        subtext: copy.gifSlashDescription,
        aliases: ["gif", "giphy"],
        group: mediaGroup ?? copy.gifSlashGroup,
        icon: <GifBoxOutlinedIcon style={{ fontSize: 18 }} />,
        onItemClick: () => setShowGifPicker(true),
    };
};

// "/meet": a Google Meet link, put into the message (MIP-3975). Offered where the chat editor
// gives a handler.
const meetSlashMenuItem = (onMeetLink: () => void, group: string): DefaultReactSuggestionItem => {
    const copy = getMessages().common.editor;
    return {
        title: copy.meetSlashTitle,
        subtext: copy.meetSlashDescription,
        aliases: ["meet", "google", "video"],
        group,
        icon: <VideoCameraFrontRoundedIcon style={{ fontSize: 18 }} />,
        onItemClick: onMeetLink,
    };
};

// Splice the Genos items INTO the existing Media group instead of
// appending them. BlockNote's menu emits one group label per group
// TRANSITION and keys labels by the group name — an out-of-place
// second "Media" run renders a duplicate label whose stale DOM node
// then survives query narrowing (the "Media Media Media" bug).
export const withGifSlashItem = (
    items: DefaultReactSuggestionItem[],
    setShowGifPicker: (value: boolean) => void,
    onMeetLink?: () => void
): DefaultReactSuggestionItem[] => {
    // BlockNote localizes its built-in group names. Its image aliases retain
    // `imageUpload` in every shipped dictionary, so use that item to discover
    // the active locale's Media label instead of comparing against English.
    const mediaGroup =
        items.find((item) => item.aliases?.includes("imageUpload"))?.group ??
        getMessages().common.editor.gifSlashGroup;
    const ours = [gifSlashMenuItem(setShowGifPicker, mediaGroup)];
    if (onMeetLink) ours.push(meetSlashMenuItem(onMeetLink, mediaGroup));
    const lastMedia = items.map((i) => i.group).lastIndexOf(mediaGroup);
    if (lastMedia === -1) {
        return [...items, ...ours];
    }
    return [...items.slice(0, lastMedia + 1), ...ours, ...items.slice(lastMedia + 1)];
};
