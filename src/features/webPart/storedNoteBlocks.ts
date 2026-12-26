import { isProtectedMediaUrl } from "../../utils/mediaAuth";

/**
 * A stored file needs a sign-in to be fetched: until the page has it, a picture keeps its place,
 * and a video or a recording shows as its file card, which fetches nothing.
 */
const PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='900'%3E%3Crect width='1200' height='900' fill='%23888' fill-opacity='.15'/%3E%3C/svg%3E";

type Block = { type?: string; props?: Record<string, unknown>; children?: Block[] };

const stand = (block: Block): Block => {
    const url = block?.props?.url;
    if (typeof url !== "string" || !isProtectedMediaUrl(url)) return block;
    if (block.type === "image") return { ...block, props: { ...block.props, url: PLACEHOLDER } };
    if (block.type !== "video" && block.type !== "audio") return block;
    const { name, caption } = block.props!;
    return { ...block, type: "file", props: { url, name, caption } };
};

export const withoutProtectedFiles = (blocks: unknown[]): unknown[] =>
    (blocks as Block[]).map((block) => ({
        ...stand(block),
        ...(Array.isArray(block?.children) && {
            children: withoutProtectedFiles(block.children),
        }),
    }));
