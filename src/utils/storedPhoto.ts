/** The server stores a HEIC photo as a JPEG, and the URL of the upload says so (MIP-3848). */
export const jpegNameOf = (fileName: string, url: string): string | null =>
    /\.hei[cf]$/i.test(fileName) && /\.jpg($|[?#])/i.test(url)
        ? fileName.replace(/\.hei[cf]$/i, ".jpg")
        : null;

/** An editor's uploader whose answer names and shows the file as it was stored. */
export const namedAsStored =
    (upload: (file: File, blockId?: string) => Promise<string>) =>
    async (file: File, blockId?: string) => {
        const url = await upload(file, blockId);
        const name = jpegNameOf(file.name, url);
        return name ? { type: "image", props: { url, name } } : url;
    };
