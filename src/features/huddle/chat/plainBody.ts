/**
 * A message body as lines of plain pieces, for the narrow chat beside a call (MIP-3960). The chat
 * itself has the full formatting; here each block is a line.
 */
import { safeWebHref } from "../../../utils/safeHref";

export type Piece = { text: string; href?: string; mention?: boolean };

type Inline = {
    type?: string;
    text?: string;
    href?: string;
    content?: Inline[] | string;
    props?: Record<string, unknown>;
};

type Block = { content?: unknown; children?: Block[]; props?: Record<string, unknown> };

const word = (value: unknown): string => (typeof value === "string" ? value : "");

const pieceOf = (node: Inline): Piece[] => {
    const props = node.props ?? {};
    switch (node.type) {
        case "mention":
            return [{ text: `@${word(props.userName)}`, mention: true }];
        case "mentionGroup":
            return [{ text: `@${word(props.groupName)}`, mention: true }];
        case "customEmoji":
            return [{ text: `:${word(props.name)}:` }];
        case "link": {
            const inner = Array.isArray(node.content) ? node.content.flatMap(pieceOf) : [];
            const text = inner.map((piece) => piece.text).join("") || word(node.href);
            return [{ text, href: safeWebHref(node.href) }];
        }
        case "hashTask":
        case "hashNote":
        case "hashChat":
        case "hashProject": {
            const label = [props.displayId, props.title, props.name, props.chatName]
                .map(word)
                .filter(Boolean)
                .slice(0, props.displayId ? 2 : 1)
                .join(" ");
            return [{ text: `#${label}`, mention: true }];
        }
        default:
            return node.text ? [{ text: node.text }] : [];
    }
};

export const linesOf = (body: unknown, bodyText: string): Piece[][] => {
    const lines: Piece[][] = [];
    const walk = (blocks: Block[]) => {
        for (const block of blocks) {
            const content = block?.content;
            if (Array.isArray(content)) lines.push((content as Inline[]).flatMap(pieceOf));
            else if (word(block?.props?.name)) lines.push([{ text: word(block.props?.name) }]);
            if (Array.isArray(block?.children)) walk(block.children);
        }
    };
    if (Array.isArray(body)) walk(body as Block[]);
    // A table or another block that holds no line of its own: the message's text stands in.
    while (lines.length && lines[lines.length - 1].length === 0) lines.pop();
    if (!lines.some((line) => line.length) && bodyText) {
        return bodyText.split("\n").map((text) => [{ text }]);
    }
    return lines;
};
