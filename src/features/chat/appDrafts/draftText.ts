/* eslint-disable @typescript-eslint/no-explicit-any -- stored message blocks, as everywhere */

const inline = (node: any): string => {
    if (typeof node === "string") return node;
    if (!node) return "";
    if (typeof node.text === "string") return node.text;
    // An inline formula keeps its source as a bare string.
    if (typeof node.content === "string") return node.content;
    const inner = Array.isArray(node.content) ? node.content.map(inline).join("") : "";
    if (node.type === "link") {
        // The full address, so a label cannot hide where it goes.
        return inner && inner !== node.href ? `${inner} (${node.href})` : String(node.href ?? "");
    }
    const props = node.props ?? {};
    if (node.type === "mention") return `@${props.userName ?? ""}`;
    if (node.type === "mentionGroup") return `@${props.groupName ?? ""}`;
    if (node.type === "hashTask") return `#${props.displayId ?? props.title ?? ""}`;
    if (node.type === "customEmoji") return `:${props.name ?? ""}:`;
    return inner || String(props.title ?? props.name ?? props.projectName ?? props.chatName ?? "");
};

const ownText = (block: any): string => {
    const content = block?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) return content.map(inline).join("");
    if (Array.isArray(content?.rows)) {
        return content.rows
            .map((r: any) =>
                (r?.cells ?? [])
                    .map((cell: any) =>
                        Array.isArray(cell) ? cell.map(inline).join("") : ownText(cell)
                    )
                    .join(" | ")
            )
            .join("\n");
    }
    // An image or a file has no words: its name or address says what it is.
    return String(block?.props?.url ?? block?.props?.name ?? "");
};

/** A draft as plain lines: everything that would be sent, readable before it is used. */
export const draftPreview = (blocks: unknown, indent = ""): string => {
    if (!Array.isArray(blocks)) return "";
    let number = 0;
    const lines: string[] = [];
    for (const block of blocks as any[]) {
        number = block?.type === "numberedListItem" ? number + 1 : 0;
        const mark =
            block?.type === "bulletListItem"
                ? "• "
                : number
                  ? `${number}. `
                  : block?.type === "checkListItem"
                    ? block.props?.checked
                        ? "☑ "
                        : "☐ "
                    : "";
        const text = ownText(block);
        if (text || mark) lines.push(`${indent}${mark}${text}`);
        const nested = draftPreview(block?.children, `${indent}  `);
        if (nested) lines.push(nested);
    }
    return lines.join("\n");
};
