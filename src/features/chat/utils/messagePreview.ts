/**
 * The first lines of a message body, for the chat list's preview (MIP-3037).
 *
 * The stored preview text (`bodyText`) is the first block flattened: it has no second line, and
 * it drops `#` references altogether. The list already holds the whole body, so the preview is
 * read from that, keeping links, mentions and references as what they are.
 */
import { getMessages } from "../../../i18n";
import { hashTaskLabel } from "../../tasks/utils/taskDisplayId";

export type PreviewPart =
    | { kind: "text"; text: string }
    | { kind: "link"; text: string }
    | { kind: "mention"; userId: string; userName: string }
    | { kind: "group"; name: string }
    | { kind: "ref"; entity: "task" | "note" | "chat" | "project"; label: string }
    | { kind: "emoji"; name: string; url: string };

export type PreviewLine = PreviewPart[];

export type MessagePreview = {
    /** At most `max` lines that have something on them, in body order. */
    lines: PreviewLine[];
    /** The picture, file, table... the message opens with: `lines` are the words after it. */
    media?: unknown;
};

const MEDIA_BLOCKS = new Set(["image", "video", "audio", "file", "table", "diagram"]);

type Node = {
    type?: string;
    text?: unknown;
    href?: unknown;
    content?: unknown;
    children?: unknown;
    props?: Record<string, string | undefined>;
};

const isNode = (value: unknown): value is Node => !!value && typeof value === "object";

const linkText = (node: Node): string => {
    const inner = Array.isArray(node.content) ? node.content : [];
    const text = inner.map((part) => (isNode(part) ? String(part.text ?? "") : "")).join("");
    return text || String(node.href ?? "");
};

const toPart = (node: Node): PreviewPart | null => {
    const props = node.props ?? {};
    switch (node.type) {
        case "link": {
            const text = linkText(node);
            return text ? { kind: "link", text } : null;
        }
        case "mention":
            return props.userName || props.userId
                ? { kind: "mention", userId: props.userId ?? "", userName: props.userName ?? "" }
                : null;
        case "mentionGroup":
            return props.groupName ? { kind: "group", name: props.groupName } : null;
        case "customEmoji":
            return props.name ? { kind: "emoji", name: props.name, url: props.url ?? "" } : null;
        case "hashTask": {
            const label = hashTaskLabel({
                taskId: props.taskId ?? "",
                displayId: props.displayId,
                title: props.title,
                labelMode: props.labelMode,
            });
            return label ? { kind: "ref", entity: "task", label } : null;
        }
        case "hashNote": {
            const label = props.title || getMessages().common.editor.hashNoteFallback;
            return { kind: "ref", entity: "note", label };
        }
        case "hashChat": {
            const label = props.chatName || getMessages().common.editor.hashChatFallback;
            return { kind: "ref", entity: "chat", label };
        }
        case "hashProject": {
            const label = props.projectName || getMessages().common.editor.hashProjectFallback;
            return { kind: "ref", entity: "project", label };
        }
        case "math": {
            const text = typeof node.content === "string" ? node.content : linkText(node);
            return text ? { kind: "text", text } : null;
        }
        default:
            return null;
    }
};

const hasSomething = (line: PreviewLine) =>
    line.some((part) => part.kind !== "text" || part.text.trim() !== "");

/** One block's inline content, split where the text itself breaks (Shift+Enter). */
const linesOfBlock = (content: unknown): PreviewLine[] => {
    const items = typeof content === "string" ? [content] : content;
    if (!Array.isArray(items)) return [];
    const lines: PreviewLine[] = [[]];
    for (const item of items) {
        if (typeof item === "string" || (isNode(item) && item.type === "text")) {
            const text = typeof item === "string" ? item : String(item.text ?? "");
            text.split("\n").forEach((piece, i) => {
                if (i > 0) lines.push([]);
                if (piece) lines[lines.length - 1].push({ kind: "text", text: piece });
            });
        } else if (isNode(item)) {
            const part = toPart(item);
            if (part) lines[lines.length - 1].push(part);
        }
    }
    return lines.filter(hasSomething);
};

export const messagePreview = (content: unknown, max = 2): MessagePreview => {
    const lines: PreviewLine[] = [];
    let media: unknown;

    const walk = (blocks: unknown) => {
        if (!Array.isArray(blocks)) return;
        for (const block of blocks) {
            if (lines.length >= max) return;
            if (!isNode(block)) continue;
            if (MEDIA_BLOCKS.has(block.type ?? "")) {
                if (lines.length === 0) media ??= block;
            } else {
                lines.push(...linesOfBlock(block.content).slice(0, max - lines.length));
            }
            walk(block.children);
        }
    };
    walk(content);

    return { lines, media };
};
