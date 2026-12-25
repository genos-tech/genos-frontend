/**
 * Which files are shown as pictures (MIP-3888): only types a browser draws. Everything else,
 * raw photos and TIFF among them, is a file card with its name, size and download.
 */

/** What the editors take as a picture block (drop, paste, the image panel). */
export const DRAWABLE_IMAGE_TYPES: string[] = [
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/apng",
    "image/gif",
    "image/webp",
    "image/avif",
    "image/bmp",
    "image/x-ms-bmp",
    "image/svg+xml",
    "image/x-icon",
    "image/vnd.microsoft.icon",
    // Safari draws these; elsewhere they fall back to the file card when they fail to load.
    "image/heic",
    "image/heif",
];

const DRAWABLE = new Set(DRAWABLE_IMAGE_TYPES);

export const isPictureType = (mime: string | null | undefined): boolean =>
    DRAWABLE.has((mime ?? "").split(";")[0].trim().toLowerCase());

/** Picture and artwork formats no `<img>` draws. A stored block is judged by these, so that an
 *  address with no extension (a GIF service, a resizer) stays a picture. */
const UNDRAWABLE = new Set(
    (
        "dng tif tiff cr2 cr3 crw nef nrw arw srf sr2 raf orf rw2 raw pef srw x3f 3fr iiq rwl " +
        "psd psb ai eps jp2 j2k exr hdr tga dds"
    ).split(" ")
);

const MAY_FAIL = new Set(["heic", "heif"]);

const extensionOf = (value: string | null | undefined): string => {
    const last = (value ?? "").split(/[?#]/)[0].split("/").pop() ?? "";
    const dot = last.lastIndexOf(".");
    return dot > 0 ? last.slice(dot + 1).toLowerCase() : "";
};

/** The extension of the address; of the name when the address has none (a `blob:` URL). */
const kindOf = (url: unknown, name: unknown): string =>
    extensionOf(typeof url === "string" && !url.startsWith("data:") ? url : "") ||
    extensionOf(typeof name === "string" ? name : "");

export const isUndrawableImage = (url: unknown, name?: unknown): boolean =>
    UNDRAWABLE.has(kindOf(url, name));

/** Drawn by some browsers only: show the picture, and the file card if it does not load. */
export const mayFailToDraw = (url: unknown, name?: unknown): boolean =>
    MAY_FAIL.has(kindOf(url, name));
