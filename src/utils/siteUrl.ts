/** Where Genos is on the web. */
const GENOS_SITE = "https://genosai.dev";

/**
 * The full address of a page of the app, for a link that leaves this page: copied, or saved in a
 * to-do. `path` starts with "/".
 *
 * On a website that is the page's own address. A part of the web app that ships inside the phone
 * app has no address of its own (`about:blank`, or a file), so its links point to the website.
 */
export const siteUrl = (path: string): string => {
    const { protocol, origin } = window.location;
    return `${/^https?:$/.test(protocol) ? origin : GENOS_SITE}${path}`;
};
