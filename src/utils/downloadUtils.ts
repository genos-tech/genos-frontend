import { trackOnce } from "../services/pending/inFlightStore";
import { inWebPart, openInApp } from "../features/webPart/webPart";
import { decodeTextBytes } from "./decodeText";
import { mediaRequestInit, resolveProtectedMediaUrl } from "./mediaAuth";
import { dataUrlToBlob } from "./pageTypes";

/**
 * Upgrade an `http://` URL to `https://` when the current page is served
 * over HTTPS. Media URLs are persisted into message bodies as absolute
 * URLs at upload time, and the backend (behind a TLS-terminating proxy)
 * sometimes stamps them with an `http://` scheme. On an HTTPS page the
 * browser blocks any `http://` subresource as Mixed Content, so the
 * `fetch()` download fails. Upgrading the scheme is the only way the
 * request can succeed — and it's safe, since the insecure variant would
 * be blocked regardless. Left untouched on plain-HTTP pages (e.g. local
 * dev against `http://localhost`).
 */
export const upgradeInsecureUrl = (url: string): string => {
    if (
        typeof window !== "undefined" &&
        window.location?.protocol === "https:" &&
        url.startsWith("http://")
    ) {
        return `https://${url.slice("http://".length)}`;
    }
    return url;
};

/**
 * BlockNote `resolveFileUrl` hook. BlockNote calls this for every
 * image/file/video block's display `src` (via its `useResolveUrl`) and
 * when opening a file block, so it's the single interception point for
 * media rendered inside a message / note / task body.
 *
 * Those bodies bake absolute media URLs into the block `props.url` at
 * upload time. Content saved before the backend started trusting the
 * proxy's forwarded scheme (see genos-api `channel_views` inline-upload
 * handler) carries an `http://` scheme, which the https SPA renders as
 * Mixed Content — today an auto-upgraded warning, and a hard block once
 * browsers stop silently upgrading passive mixed content. Historical
 * content can't be un-baked, so upgrade the scheme at render time.
 *
 * No-op on plain-http pages (local dev) and for `blob:` / relative URLs.
 *
 * Also where protected attachments pick up the session's own credential
 * instead of relying on the browser to attach the refresh cookie — see
 * `utils/mediaAuth`. Being the single interception point is what lets that
 * apply to every editor and preview surface without touching any of them.
 */
export const resolveInsecureFileUrl = (url: string): Promise<string> =>
    resolveProtectedMediaUrl(upgradeInsecureUrl(url));

/**
 * Downloads a file from a URL using blob to ensure proper local download
 * instead of opening in a new tab
 */
const saveFile = (
    rawUrl: string,
    nameFor: (type: string) => string | undefined
): Promise<void> =>
    // Keyed by the address as the caller holds it, which is what its button asks about.
    trackOnce(`download:${rawUrl}`, () => fetchAndSave(upgradeInsecureUrl(rawUrl), nameFor));

const fetchAndSave = async (
    url: string,
    nameFor: (type: string) => string | undefined
): Promise<void> => {
    // The phone app has its own viewer, which can also save and share (MIP-3500).
    if (inWebPart()) return openInApp(url);
    try {
        // Fetch the file as a blob to handle CORS and ensure proper download.
        // Two credentials, because either can be the one that works. The
        // Bearer header is the session's actual identity; `credentials:
        // "include"` attaches the HttpOnly refresh cookie, which is all
        // there is when no token has been pushed in yet. Bare fetch()
        // defaults to same-origin credentials, which sends nothing to the
        // cross-origin API host and would 401 every attachment download.
        // Another site's address gets neither (`mediaRequestInit`).
        let blob: Blob;
        // A picture shown from a `data:` address (an SVG) is read here.
        if (url.startsWith("data:image/")) {
            blob = dataUrlToBlob(url);
        } else {
            const response = await fetch(url, mediaRequestInit(url));
            if (!response.ok) throw new Error("Network response was not ok");
            blob = await response.blob();
        }

        // Extract proper filename from URL if not provided
        let finalFilename = nameFor(blob.type);
        if (!finalFilename) {
            const urlParts = url.split("#")[0].split("/");
            const urlFilename = urlParts[urlParts.length - 1];
            if (urlFilename && urlFilename.includes(".")) {
                finalFilename = decodeURIComponent(urlFilename);
            } else {
                // Determine file extension from blob type
                const extension = blob.type.split("/")[1] || "bin";
                finalFilename = `attachment.${extension}`;
            }
        }

        // Create blob URL and download
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = finalFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // Clean up the blob URL to free memory
        window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
        console.error("Download failed:", error);
        // Fallback to the original method if fetch fails
        const link = document.createElement("a");
        link.href = url;
        // Only an ordinary file address is followed.
        if (!["http:", "https:", "blob:"].includes(link.protocol)) return;
        link.download = nameFor("") || "attachment";
        link.target = "_blank"; // This will open in new tab as fallback
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
};

// The types whose extension is not the end of their name.
const PICTURE_EXTENSIONS: Record<string, string> = {
    "image/svg+xml": "svg",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/avif": "avif",
    "image/bmp": "bmp",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/x-icon": "ico",
    "image/vnd.microsoft.icon": "ico",
};

/** The picture extension an address ends in, if it ends in one. */
const pictureExtensionOf = (url: string): string | undefined => {
    if (/^(data|blob):/.test(url)) return undefined;
    const end = /\.([a-z0-9]+)$/i.exec(url.split(/[?#]/)[0])?.[1].toLowerCase();
    if (end === "jpeg") return "jpg";
    return Object.values(PICTURE_EXTENSIONS).find((extension) => extension === end);
};

/** Saves a file under `filename`, else under the name its address ends in. */
export const downloadFile = (url: string, filename?: string): Promise<void> =>
    saveFile(url, () => filename);

/** Saves a picture as `<stem>.<extension of its type>`: by its address when the type does not
 *  say, and as `.png` when neither does. */
export const downloadPicture = (url: string, stem: string): Promise<void> =>
    saveFile(
        url,
        (type) => `${stem}.${PICTURE_EXTENSIONS[type] ?? pictureExtensionOf(url) ?? "png"}`
    );

/**
 * Fetch an attachment as TEXT, through the same authenticated path as
 * `downloadFile` (`serve_media` gates each file per user; its forced
 * `Content-Disposition: attachment` header does not affect `fetch`).
 *
 * Decodes UTF-8 and falls back to Shift-JIS for files that are not valid
 * UTF-8 (see `decodeTextBytes`). Unlike `downloadFile` this THROWS on
 * failure: there is no sensible "open it in a tab" fallback for a read,
 * and the caller needs to tell the user the import could not start.
 */
export const fetchMediaText = async (rawUrl: string): Promise<string> => {
    const url = upgradeInsecureUrl(rawUrl);
    // Local object URLs (a not-yet-uploaded attachment) carry no session.
    const response = await fetch(url, mediaRequestInit(url));
    if (!response.ok) throw new Error(`Could not read the file (${response.status})`);
    return decodeTextBytes(await response.arrayBuffer());
};
