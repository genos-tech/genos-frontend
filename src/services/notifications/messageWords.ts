/** What a notification says about a message with no words of its own (MIP-4204): a photo, a GIF,
 *  a video, a file. The same rules and words as the server's push (genos-api
 *  `origin/services/message_words.py`). */
// Leaf modules, not the `../../i18n` barrel: a web worker imports this file.
import { getMessages } from "../../i18n/getMessages";
import { fmt } from "../../i18n/interpolate";

type Kind = "image" | "gif" | "video" | "audio" | "file";
interface Item {
    kind: Kind;
    /** For a file only. */
    name: string;
}
type Raw = Record<string, unknown>;

const MEDIA = new Set(["image", "video", "audio", "file"]);
const NAME_MAX = 100;

const asRaw = (value: unknown): Raw | null =>
    value && typeof value === "object" ? (value as Raw) : null;
const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** Every block of a body, nested ones too, in reading order. */
const blocksOf = (body: unknown): Raw[] =>
    (Array.isArray(body) ? body : []).flatMap((value) => {
        const block = asRaw(value);
        return block ? [block, ...blocksOf(block.children)] : [];
    });

const pathOf = (url: string): string => url.split(/[?#]/)[0];

const fileName = (path: string): string => {
    const last = path.slice(path.lastIndexOf("/") + 1);
    try {
        return decodeURIComponent(last);
    } catch {
        return last;
    }
};

const mediaOf = (body: unknown): Item[] =>
    blocksOf(body).flatMap((block) => {
        const type = str(block.type);
        const props = asRaw(block.props);
        if (!MEDIA.has(type) || !props) return [];
        const url = str(props.url);
        const name = str(props.name).trim();
        // A block with neither is an empty placeholder: nothing was sent in it.
        if (!url && !name) return [];
        const path = pathOf(url);
        const kind: Kind =
            type === "image" && path.toLowerCase().endsWith(".gif") ? "gif" : (type as Kind);
        return [
            { kind, name: kind === "file" ? (name || fileName(path)).slice(0, NAME_MAX) : "" },
        ];
    });

const inlineText = (value: unknown): string => {
    if (typeof value === "string") return value;
    const node = asRaw(value);
    if (!node) return "";
    const props = asRaw(node.props);
    if (node.type === "mention" && props) return `@${str(props.userName)}`;
    if (node.type === "hashTask" && props) return `#${str(props.displayId) || "task"}`;
    if (typeof node.text === "string") return node.text;
    return Array.isArray(node.content) ? node.content.map(inlineText).join("") : "";
};

const textOf = (body: unknown): string =>
    blocksOf(body)
        .map((block) => inlineText({ content: block.content }))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

/** Only empty lines: what a composer sends with files it uploads after the message. */
const isBlank = (body: unknown): boolean =>
    Array.isArray(body) &&
    body.length > 0 &&
    body.every((value) => {
        const block = asRaw(value);
        const empty = (list: unknown) => !Array.isArray(list) || list.length === 0;
        return block?.type === "paragraph" && empty(block.content) && empty(block.children);
    });

const kindOfMime = (mime: string): Kind => {
    if (mime === "image/gif") return "gif";
    const family = mime.split("/")[0];
    return MEDIA.has(family) ? (family as Kind) : "file";
};

const say = (items: Item[]): string => {
    const words = getMessages().services.notifications.media;
    const names: Record<Kind, [one: string, many: string]> = {
        audio: [words.audio, words.audios],
        file: [words.file, words.files],
        gif: [words.gif, words.gifs],
        image: [words.photo, words.photos],
        video: [words.video, words.videos],
    };
    if (items.length === 0) return words.attachment;
    if (items.length === 1) {
        const { kind, name } = items[0];
        const word = names[kind][0];
        return kind === "file" && name ? fmt(words.fileNamed, { name, word }) : word;
    }
    const counts = new Map<Kind, number>();
    items.forEach(({ kind }) => counts.set(kind, (counts.get(kind) ?? 0) + 1));
    return [...counts]
        .map(([kind, n]) => (n > 1 ? fmt(names[kind][1], { n }) : names[kind][0]))
        .join(words.listComma);
};

/**
 * What to show in place of the stored line: the message's text if it has any, else what came
 * with it. Undefined for a message that brought nothing: its stored line stands.
 */
export const mediaMessageWords = (message: {
    body?: unknown;
    bodyText?: string | null;
    attachments?: { mime?: string | null; fileName?: string | null }[] | null;
}): string | undefined => {
    const { body, bodyText, attachments } = message;
    const media = mediaOf(body);
    // Not the stored line: a client that begins with the file writes the file's label there.
    if (media.length > 0) return textOf(body) || say(media);
    if (bodyText?.trim() || textOf(body) || !isBlank(body)) return undefined;
    return say(
        (attachments ?? []).map((row) => {
            const kind = kindOfMime(row.mime ?? "");
            return { kind, name: kind === "file" ? (row.fileName ?? "").slice(0, NAME_MAX) : "" };
        })
    );
};
