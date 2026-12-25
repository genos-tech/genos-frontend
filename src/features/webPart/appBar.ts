/**
 * The phone app's top bar, filled by the page it shows (MIP-3842).
 *
 * A screen of the app has one bar, its own. Instead of drawing a second header, the page tells the
 * app which title and actions that bar should have; the app draws them as native buttons and a
 * native menu, and says which one was tapped. The messages are the ones of `shared/web-part.ts` in
 * genos-mobile.
 *
 * Only an app that can do this says so (`bar=1` in the address it opens). In a browser, and in an
 * older build of the app, `hasAppBar()` is false and every header is drawn as it always was.
 */
import { createContext, useContext, useEffect, useId } from "react";

import {
    MORE_MENU_GROUPS,
    orderMoreMenuItems,
    type MoreMenuKind,
} from "../../components/ui/moreMenuOrder";
import { FROM_APP_EVENT, inWebPart, tellApp, WEB_PART_BAR_MARK } from "./webPart";

/** The app draws each with the matching system symbol; one it does not know has none. */
export type BarIcon =
    | "add"
    | "ai"
    | "archive"
    | "child"
    | "code"
    | "comments"
    | "compose"
    | "dashboard"
    | "delete"
    | "export"
    | "fields"
    | "folder"
    | "graph"
    | "history"
    | "import"
    | "info"
    | "link"
    | "list"
    | "members"
    | "mute"
    | "new-project"
    | "open"
    | "reload"
    | "report"
    | "share"
    | "statuses"
    | "tag"
    | "task"
    | "tasks"
    | "template"
    | "unmute"
    | "wrap";

export interface BarAction {
    /** Unique within its part. */
    id: string;
    /** Already in the person's language. */
    label: string;
    icon: BarIcon;
    /** Drawn with a check mark: a view that is switched on. */
    on?: boolean;
    danger?: boolean;
    disabled?: boolean;
    /** A count on a button, such as open comments. */
    badge?: number;
    onPress: () => void;
}

/** What one component adds to the bar. */
export interface BarPart {
    title?: string;
    buttons?: BarAction[];
    /** Sections of the "more" menu. */
    menu?: BarAction[][];
}

export type BarItemMessage = Omit<BarAction, "onPress">;
export interface BarMessage {
    type: "bar";
    title: string;
    buttons: BarItemMessage[];
    menu: BarItemMessage[][];
}

export const hasAppBar = (): boolean => {
    if (!inWebPart()) return false;
    try {
        return sessionStorage.getItem(WEB_PART_BAR_MARK) !== null;
    } catch {
        return false;
    }
};

/**
 * Around an editor of the note pool, with whether it is the one shown. Null everywhere else, so an
 * editor elsewhere (settings, a scheduled message) keeps its own buttons.
 */
export const BarScope = createContext<boolean | null>(null);

/** An editor of the note pool in the phone app: its buttons are in the app's bar. */
export const useNoteInAppBar = (): { inBar: boolean; shown: boolean } => {
    const active = useContext(BarScope);
    const inBar = active !== null && hasAppBar();
    return { inBar, shown: inBar && active === true };
};

/** The app refuses a bar with a longer title or label, such as one with a long project name. */
const LONGEST_LABEL = 200;
const clip = (text: string) =>
    text.length > LONGEST_LABEL ? `${text.slice(0, LONGEST_LABEL - 1)}…` : text;

const parts = new Map<string, BarPart & { order: number }>();
let sent = "";
let queued = false;
let listening = false;

const actionsOf = (part: BarPart) => [...(part.buttons ?? []), ...(part.menu ?? []).flat()];

const publish = () => {
    queued = false;
    const ordered = [...parts.entries()].sort(([, a], [, b]) => a.order - b.order);
    const plain = ([key]: [string, BarPart]) => {
        return ({ onPress: _, id, label, ...rest }: BarAction): BarItemMessage => ({
            id: `${key}/${id}`,
            label: clip(label),
            ...rest,
        });
    };
    const sections = ordered.flatMap((entry) =>
        (entry[1].menu ?? []).map((section) => section.map(plain(entry)))
    );
    // Whatever deletes is last, as in every menu.
    const safe = sections.map((section) => section.filter((item) => !item.danger));
    const danger = sections.flatMap((section) => section.filter((item) => item.danger));
    const message: BarMessage = {
        type: "bar",
        title: clip(ordered.map(([, part]) => part.title).find(Boolean) ?? ""),
        buttons: ordered.flatMap((entry) => (entry[1].buttons ?? []).map(plain(entry))),
        menu: [...safe, danger].filter((section) => section.length > 0),
    };
    const now = JSON.stringify(message);
    if (now === sent) return;
    sent = now;
    tellApp(message);
};

/** After the components of one update have all said their part. */
const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(publish);
};

const onFromApp = (event: Event) => {
    let answer: { type?: unknown; id?: unknown };
    try {
        answer = JSON.parse(String((event as MessageEvent).data));
    } catch {
        return;
    }
    if (answer?.type !== "bar-action" || typeof answer.id !== "string") return;
    const at = answer.id.lastIndexOf("/");
    const part = parts.get(answer.id.slice(0, at));
    const id = answer.id.slice(at + 1);
    const action = part && actionsOf(part).find((one) => one.id === id);
    if (action && !action.disabled) action.onPress();
};

/**
 * Adds to the app's bar while the component is there; a null part adds nothing. `order` places it:
 * the lowest comes first, and the first title wins.
 */
export const useAppBar = (order: number, part: BarPart | null): void => {
    const key = useId();
    const wanted = part !== null && hasAppBar();
    useEffect(() => {
        if (!wanted || !part) return;
        if (!listening) {
            listening = true;
            window.addEventListener(FROM_APP_EVENT, onFromApp);
        }
        parts.set(key, { ...part, order });
        schedule();
        return () => {
            parts.delete(key);
            schedule();
        };
    });
};

const GROUP_OF = new Map<MoreMenuKind, string>(
    MORE_MENU_GROUPS.flatMap(({ group, kinds }) =>
        (kinds as readonly MoreMenuKind[]).map((kind) => [kind, group] as const)
    )
);

export interface MenuItemLike {
    id: string;
    kind?: MoreMenuKind;
    label: string;
    onClick: () => void;
    visible?: boolean;
    danger?: boolean;
    disabled?: boolean;
    active?: boolean;
}

/**
 * The items of a "…" menu as sections of the app's menu, in the order every menu follows. `icon`
 * names each item's symbol: the web's icons are drawings the app cannot use.
 */
export const barSections = <T extends MenuItemLike>(
    items: T[],
    icon: (item: T) => BarIcon
): BarAction[][] => {
    const sections: BarAction[][] = [];
    let last: string | undefined;
    for (const item of orderMoreMenuItems(items)) {
        const group = (item.kind && GROUP_OF.get(item.kind)) ?? last ?? "open";
        if (group !== last || sections.length === 0) sections.push([]);
        last = group;
        sections[sections.length - 1]!.push({
            id: item.id,
            label: item.label,
            icon: icon(item),
            onPress: item.onClick,
            ...(item.danger && { danger: true }),
            ...(item.disabled && { disabled: true }),
            ...(item.active && { on: true }),
        });
    }
    return sections;
};

/** Puts a link on the clipboard. A tap in the app's bar is not a tap in the page, which the web
 *  view's clipboard asks for, so there the app copies it. */
export const copyLink = async (url: string): Promise<void> => {
    if (hasAppBar()) tellApp({ type: "copy-link", url });
    else await navigator.clipboard.writeText(url);
};

/** For tests: forgets every part. */
export const resetAppBar = (): void => {
    parts.clear();
    sent = "";
    queued = false;
};
