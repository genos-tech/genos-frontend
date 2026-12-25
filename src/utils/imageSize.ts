import { isPictureType } from "./drawableImage";

/**
 * The pixel size of a message image, known BEFORE it loads, so its row is
 * drawn at its final height and the list does not move (MIP-3198).
 *
 * Two sources:
 *  - the image URL's fragment (`…/photo.png#size=800x600`), written when an
 *    image is uploaded or a GIF is picked. A fragment is never sent to the
 *    server, needs no editor schema change, and goes wherever the block goes
 *    (edit, forward, copy into a task).
 *  - for images sent before that, what this browser saw when it loaded them.
 */
export type ImageSize = { width: number; height: number };

const FRAGMENT = /#size=(\d{1,5})x(\d{1,5})$/;
const STORAGE_KEY = "genos.imageSizes";
const MAX_REMEMBERED = 500;

const toSize = (width: unknown, height: unknown): ImageSize | undefined =>
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    (width as number) > 0 &&
    (height as number) > 0
        ? { width: width as number, height: height as number }
        : undefined;

/** `url` carrying `size`. Unchanged without a size, or when the URL already has a fragment. */
export const withImageSize = (url: string, size: Partial<ImageSize> | undefined): string => {
    const known = toSize(size?.width, size?.height);
    if (!known || !url || url.includes("#")) return url;
    const withSize = `${url}#size=${known.width}x${known.height}`;
    return FRAGMENT.test(withSize) ? withSize : url;
};

let remembered: Map<string, [number, number]> | null = null;

/** What is stored names no file: media URLs are private, this key outlives a sign-out. */
const keyOf = (url: string): string => {
    let hash = 0x811c9dc5; // FNV-1a
    for (let i = 0; i < url.length; i += 1) {
        hash = Math.imul(hash ^ url.charCodeAt(i), 0x01000193);
    }
    return `${(hash >>> 0).toString(36)}.${url.length}`;
};

const memory = (): Map<string, [number, number]> => {
    if (remembered) return remembered;
    try {
        remembered = new Map(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"));
    } catch {
        remembered = new Map();
    }
    return remembered;
};

export const knownImageSize = (url: unknown): ImageSize | undefined => {
    if (typeof url !== "string" || !url) return undefined;
    const match = FRAGMENT.exec(url);
    if (match) return toSize(Number(match[1]), Number(match[2]));
    const seen = memory().get(keyOf(url));
    return seen ? toSize(seen[0], seen[1]) : undefined;
};

/** Keep what a loaded image measured, for a URL that does not carry its size. */
export const rememberImageSize = (url: unknown, width: number, height: number): void => {
    if (typeof url !== "string" || !url || url.startsWith("data:") || FRAGMENT.test(url)) return;
    if (!toSize(width, height)) return;
    const map = memory();
    const key = keyOf(url);
    const seen = map.get(key);
    if (seen && seen[0] === width && seen[1] === height) return;
    map.delete(key);
    map.set(key, [width, height]);
    // A Map keeps insertion order, so the first key is the oldest.
    while (map.size > MAX_REMEMBERED) map.delete(map.keys().next().value as string);
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...map]));
    } catch {
        // Storage full or blocked: the sizes last as long as the tab.
    }
};

/**
 * Remember a picture that has just loaded. An SVG with no size of its own
 * reports a default one (150 x 150) but fills a box that a caption widens, so
 * there the drawn size is the one to hold next time (MIP-3199). Only in a box
 * nobody resized: every other picture draws no wider than its own size.
 */
export const rememberDrawnImage = (url: unknown, img: HTMLImageElement): void => {
    const box = img.closest<HTMLElement>(".bn-file-block-content-wrapper");
    const stretched = box?.style.width === "fit-content" && img.clientWidth > img.naturalWidth;
    rememberImageSize(
        url,
        stretched ? img.clientWidth : img.naturalWidth,
        stretched ? img.clientHeight : img.naturalHeight
    );
};

/**
 * The size of an image file about to be uploaded, `undefined` for anything
 * the browser cannot decode this way. Never rejects: a missing size only
 * means the row is sized when the image loads, as before.
 */
export const readImageFileSize = async (file: File): Promise<ImageSize | undefined> => {
    if (!isPictureType(file.type) || typeof createImageBitmap !== "function") return;
    try {
        const bitmap = await createImageBitmap(file);
        const size = toSize(bitmap.width, bitmap.height);
        bitmap.close();
        return size;
    } catch {
        return undefined;
    }
};

const PLACEHOLDER = "data:image/svg+xml,%3Csvg%20data-size-placeholder%3D%221%22";

/**
 * A blank picture of the same pixel size, to be the `<img>`'s `src` until the
 * real one is there. The browser then lays the box out under the very rules
 * the loaded picture will get, at any width, so nothing has to copy them.
 */
export const sizePlaceholder = ({ width, height }: ImageSize): string =>
    PLACEHOLDER +
    encodeURIComponent(
        ` xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"/>`
    );

export const isSizePlaceholder = (src: string): boolean => src.startsWith(PLACEHOLDER);

/** An image block of a message body: its block id and its URL. */
export const imageBlockUrls = (blocks: unknown): Map<string, string> => {
    const urls = new Map<string, string>();
    const walk = (list: unknown) => {
        if (!Array.isArray(list)) return;
        for (const block of list) {
            if (block?.type === "image" && typeof block.id === "string" && block.props?.url) {
                urls.set(block.id, String(block.props.url));
            }
            walk(block?.children);
        }
    };
    walk(blocks);
    return urls;
};

/**
 * The same, for the images a read-only BlockNote editor draws: it builds each
 * `<img>` without a `src` and sets it once the URL has resolved.
 */
export const holdImageBoxes = (root: ParentNode, urls: Map<string, string>): void => {
    for (const img of root.querySelectorAll("img.bn-visual-media:not([src])")) {
        const id = img.closest("[data-id]")?.getAttribute("data-id");
        const size = id ? knownImageSize(urls.get(id)) : undefined;
        if (!size) continue;
        img.setAttribute("src", sizePlaceholder(size));
    }
};
