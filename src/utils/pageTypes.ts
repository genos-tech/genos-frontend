/** An SVG is a document as well as a picture, so it is shown from a `data:` address, which has an
 *  origin of its own. */
export const isSvg = (type: string | null | undefined): boolean =>
    /^image\/svg\+xml\s*(;|$)/i.test(type ?? "");

export const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

/** The file a `data:` address holds, read here: the page's policy allows no request for one. */
export const dataUrlToBlob = (url: string): Blob => {
    const comma = url.indexOf(",");
    const head = url.slice("data:".length, comma);
    const body = url.slice(comma + 1);
    const type = head.replace(/;base64$/i, "");
    if (!/;base64$/i.test(head)) return new Blob([decodeURIComponent(body)], { type });
    return new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type });
};
