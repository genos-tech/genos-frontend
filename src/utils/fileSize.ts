import { useEffect, useState } from "react";

import { upgradeInsecureUrl } from "./downloadUtils";
import { isProtectedMediaUrl, mediaRequestInit } from "./mediaAuth";

/** The size of one of our stored files, asked for with `HEAD`: the headers only, never the
 *  bytes. `undefined` for another site's address or a file that cannot be asked about. */
const sizes = new Map<string, Promise<number | undefined>>();

export const fetchFileSize = (rawUrl: string): Promise<number | undefined> => {
    const url = upgradeInsecureUrl(rawUrl.split("#")[0]);
    if (!isProtectedMediaUrl(url) || typeof fetch !== "function") {
        return Promise.resolve(undefined);
    }
    let size = sizes.get(url);
    if (!size) {
        size = fetch(url, { ...mediaRequestInit(url), method: "HEAD" })
            .then((res) => {
                const length = res.ok ? Number(res.headers.get("Content-Length")) : NaN;
                if (Number.isInteger(length) && length > 0) return length;
                sizes.delete(url);
                return undefined;
            })
            .catch(() => {
                sizes.delete(url);
                return undefined;
            });
        sizes.set(url, size);
    }
    return size;
};

/** `known` when the size is at hand (a `File` being uploaded), else asked for. */
export const useFileSize = (url: string | undefined, known?: number): number | undefined => {
    const [asked, setAsked] = useState<{ url: string; size: number | undefined }>();
    useEffect(() => {
        if (known != null || !url) return;
        let alive = true;
        void fetchFileSize(url).then((size) => {
            if (alive) setAsked({ url, size });
        });
        return () => {
            alive = false;
        };
    }, [url, known]);
    return known ?? (asked && asked.url === url ? asked.size : undefined);
};
