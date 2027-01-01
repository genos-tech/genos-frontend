/** The app's number in the App Store: digits only, so nothing else reaches a page's head. */
export function appId(value: string | undefined): string | null {
    const id = value?.trim() ?? "";
    return /^[0-9]{6,12}$/.test(id) ? id : null;
}

export function appStoreUrl(value: string | undefined): string | null {
    const id = appId(value);
    return id ? `https://apps.apple.com/app/id${id}` : null;
}
