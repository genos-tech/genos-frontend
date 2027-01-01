import { useLayoutEffect, useState, useSyncExternalStore } from "react";

/**
 * Keeps the call line usable while a dialog is open (MIP-3556). A dialog hides everything else
 * on `<body>` from screen readers and takes back a focus that leaves it. The line has its own
 * box there, which is the one exception; the page behind stays shut out.
 *
 * The dialogs are MUI's (Joy `Modal`, `Drawer`): a child of `<body>` whose content stands
 * between two focus sentinels, and every one but the newest is marked `aria-hidden`.
 */

const HOST_ID = "huddle-line-host";

type Dialog = { start: Element; content: HTMLElement; end: HTMLElement };

const topDialog = (): Dialog | null => {
    for (const root of Array.from(document.body.children).reverse()) {
        if (root.getAttribute("aria-hidden") === "true") continue;
        const start = root.querySelector(':scope > [data-testid="sentinelStart"]');
        const content = start?.nextElementSibling as HTMLElement | null | undefined;
        const end = content?.nextElementSibling as HTMLElement | null | undefined;
        if (start && content && end) return { start, content, end };
    }
    return null;
};

const subscribeDialogs = (listener: () => void): (() => void) => {
    const opened = new MutationObserver(listener);
    opened.observe(document.body, { childList: true });
    const hidden = new MutationObserver(listener);
    hidden.observe(document.body, { subtree: true, attributeFilter: ["aria-hidden"] });
    return () => {
        opened.disconnect();
        hidden.disconnect();
    };
};

/** Is a dialog open over the page? It covers the call window too. */
export const useDialogOpen = (): boolean =>
    useSyncExternalStore(subscribeDialogs, () => topDialog() !== null);

const stopsIn = (host: HTMLElement) =>
    Array.from(host.querySelectorAll<HTMLElement>("button, a[href], [tabindex]")).filter(
        (element) => element.tabIndex >= 0 && !element.hasAttribute("disabled")
    );

/** Some screen readers also leave out whatever is outside an `aria-modal` dialog, hidden or
 *  not: the one on top takes the line in as its own. */
const lineOwner = () => {
    let owner: Element | null = null;
    const othersOwnedBy = (element: Element) =>
        (element.getAttribute("aria-owns") ?? "").split(" ").filter((id) => id && id !== HOST_ID);
    return (next: Element | null) => {
        if (next === owner) return;
        if (owner) {
            const rest = othersOwnedBy(owner).join(" ");
            if (rest) owner.setAttribute("aria-owns", rest);
            else owner.removeAttribute("aria-owns");
        }
        next?.setAttribute("aria-owns", [...othersOwnedBy(next), HOST_ID].join(" "));
        owner = next;
    };
};

const keepBesideDialogs = (host: HTMLElement): (() => void) => {
    // Which way the last key moves the focus, if it was Tab.
    let tab: "on" | "back" | null = null;
    let passing = false;
    const own = lineOwner();

    const sync = () => {
        if (host.hasAttribute("aria-hidden")) host.removeAttribute("aria-hidden");
        const content = topDialog()?.content;
        const modal = content?.matches('[aria-modal="true"]')
            ? content
            : content?.querySelector('[aria-modal="true"]');
        own(modal ?? null);
    };
    const opened = new MutationObserver(sync);
    opened.observe(document.body, { childList: true });
    const hidden = new MutationObserver(sync);
    hidden.observe(document.body, { subtree: true, attributeFilter: ["aria-hidden"] });
    sync();

    const onAnyKey = (event: KeyboardEvent) => {
        tab = event.key !== "Tab" ? null : event.shiftKey ? "back" : "on";
    };
    // Tab past either end of the dialog comes to the line instead of going round.
    const onAnyFocus = (event: FocusEvent) => {
        if (passing) {
            event.stopPropagation();
            return;
        }
        const dialog = tab && topDialog();
        const isLeaving =
            dialog &&
            ((tab === "on" && event.target === dialog.end) ||
                (tab === "back" && event.target === dialog.start));
        if (!isLeaving) return;
        const stops = stopsIn(host);
        const next = tab === "on" ? stops[0] : stops[stops.length - 1];
        if (!next) return;
        event.stopPropagation();
        next.focus();
    };
    // The dialog's focus trap listens on `document`: it does not hear of a focus on the line.
    const onLineFocus = (event: FocusEvent) => {
        if (topDialog()) event.stopPropagation();
    };
    const onLineKey = (event: KeyboardEvent) => {
        const dialog = topDialog();
        if (!dialog) return;
        if (event.key === "Tab") {
            const stops = stopsIn(host);
            if (event.target !== (event.shiftKey ? stops[0] : stops[stops.length - 1])) return;
            // The focus goes next to the dialog's controls, and this same Tab takes the step in.
            if (event.shiftKey) {
                passing = true;
                dialog.end.focus();
                passing = false;
            } else {
                dialog.content.focus();
            }
        } else if (event.key === "Escape" && !event.defaultPrevented) {
            // The dialog never hears a key pressed out here, so it is passed on.
            event.preventDefault();
            event.stopPropagation();
            dialog.content.focus();
            dialog.content.dispatchEvent(
                new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
            );
        }
    };

    window.addEventListener("keydown", onAnyKey, true);
    window.addEventListener("focusin", onAnyFocus, true);
    host.addEventListener("focusin", onLineFocus);
    host.addEventListener("keydown", onLineKey);
    return () => {
        window.removeEventListener("keydown", onAnyKey, true);
        window.removeEventListener("focusin", onAnyFocus, true);
        host.removeEventListener("focusin", onLineFocus);
        host.removeEventListener("keydown", onLineKey);
        opened.disconnect();
        hidden.disconnect();
        own(null);
    };
};

let shared: HTMLElement | null = null;
let users = 0;
let stopKeeping = () => {};

/** The box on `<body>` the call line and the ringing cards are drawn in: one for all of them. */
export const useLineHost = (): HTMLElement => {
    const [host] = useState(
        () => (shared ??= Object.assign(document.createElement("div"), { id: HOST_ID }))
    );
    useLayoutEffect(() => {
        if (users === 0) {
            document.body.appendChild(host);
            stopKeeping = keepBesideDialogs(host);
        }
        users += 1;
        return () => {
            users -= 1;
            if (users > 0) return;
            stopKeeping();
            host.remove();
        };
    }, [host]);
    return host;
};
