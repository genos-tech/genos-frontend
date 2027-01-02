import {
    KeyboardEvent,
    ReactNode,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Box, Typography } from "@mui/joy";

import { focusRing, g, type } from "../../../theme/tokens";
import { AppTooltip } from "../AppTooltip";
import { touchTargetSx } from "../touchTargets";
import { CUE_W, cueMask } from "./cueMask";

/**
 * The one tab strip (MIP-1132). The thread tabs, the inbox tabs and three
 * near-identical note tab lists each hand-built their own: different
 * heights, a gradient pill here, an underline there, and (for two of them)
 * plain buttons a screen reader never heard as tabs.
 *
 * Flat, quiet: the selected tab is primary text with a 2 px accent
 * underline; the rest are secondary text with a hover fill. It is a real
 * `tablist`: roving tabindex, Arrow keys (mirrored in right-to-left),
 * Home / End, and `aria-selected`. Narrow screens scroll the strip
 * sideways instead of squeezing labels, and the selected tab scrolls into
 * view. While the strip can scroll, the edge with more tabs fades out (and
 * the fade goes at the end of the scroll), so a tab past the edge is not
 * missed (MIP-1982); it follows the page direction.
 *
 * Close buttons stay OUT of the tablist: a `tablist` may only own `tab`s
 * (axe: aria-required-children, critical), so the visible x is a pointer /
 * touch affordance (`aria-hidden`), the keyboard path is Delete on the tab
 * (`aria-keyshortcuts`), and screen-reader browse mode gets real "Close
 * <title>" buttons in a visually hidden group after the strip (MIP-1173).
 * Touch screen readers (iOS VoiceOver has no Delete key) reach those buttons by
 * swiping; when one takes focus it is UNCLIPPED and drawn at the strip's end as a
 * labelled button, so the cursor lands on something that can be seen (MIP-1242).
 *
 * It does not render the panels; the caller shows the content for `value`.
 * Give each tab a `panelId` and the panel `role="tabpanel"` with that id to
 * link them for assistive tech.
 */

export type TabItem = {
    id: string;
    label: ReactNode;
    icon?: ReactNode;
    /** A small chip after the label that never truncates with it (an HTML note's mark). */
    badge?: ReactNode;
    /** A count after the label (unread, pending). Hidden at 0 or unset. */
    count?: number;
    /** Accent the count: something needs the person's attention. */
    attention?: boolean;
    disabled?: boolean;
    /** Shows a close button after the label (note tabs). */
    closable?: boolean;
    /** `id` of the panel this tab controls. */
    panelId?: string;
    /** Native hint for a truncated label. */
    title?: string;
    /** A second line of that hint only, not part of the tab's name. */
    hint?: string;
};

type TabStripProps = {
    tabs: TabItem[];
    value: string;
    onChange: (id: string) => void;
    onClose?: (id: string) => void;
    /** Names the group for assistive tech ("Inbox sections"). Localized. */
    ariaLabel: string;
    /** Accessible name of each close button. Localized; needed with `onClose`. */
    closeLabel?: string;
    /** `sm` is 28 px tall (inside a panel); `md` 32 px (a page's own tabs). */
    size?: "sm" | "md";
    /** Cap a long label (note titles) at this width. */
    maxLabelWidth?: number;
    /** Draw the baseline under the whole strip. Default true. */
    baseline?: boolean;
    /** Show each tab's `title` and `hint` in the app's tooltip, not the browser's. */
    appHints?: boolean;
    /** The app shortcut that closes the SELECTED tab: shown on its x, and announced. */
    closeShortcut?: { text: string; aria: string };
};

// The hidden "Close <title>" button: a pixel until focused, then a visible, labelled
// button over the strip's end. `:focus`, not `:focus-visible`: a screen reader moves
// focus programmatically, which the browser does not count as keyboard focus.
const closeButtonSx = {
    all: "unset",
    boxSizing: "border-box",
    position: "absolute",
    insetBlockStart: 0,
    insetInlineEnd: 0,
    width: "1px",
    height: "1px",
    margin: "-1px",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
    pointerEvents: "none",
    "&:focus": {
        width: "auto",
        maxWidth: "min(280px, 80vw)",
        height: "100%",
        margin: 0,
        px: 1.5,
        display: "inline-flex",
        alignItems: "center",
        overflow: "hidden",
        textOverflow: "ellipsis",
        clip: "auto",
        pointerEvents: "auto",
        zIndex: 2,
        cursor: "pointer",
        background: g.surface.raised,
        color: g.text.primary,
        border: `1px solid ${g.border.strong}`,
        borderRadius: g.radius.sm,
        boxShadow: g.shadow.md,
        ...type("body-sm"),
        ...focusRing,
    },
} as const;

export const TabStrip = ({
    tabs,
    value,
    onChange,
    onClose,
    ariaLabel,
    closeLabel,
    size = "md",
    maxLabelWidth,
    baseline = true,
    appHints = false,
    closeShortcut,
}: TabStripProps) => {
    const listRef = useRef<HTMLDivElement>(null);
    // Which edges have more tabs behind them. `start` / `end` follow the page direction.
    const [cues, setCues] = useState({ start: false, end: false, rtl: false });
    const measureCues = useCallback(() => {
        const el = listRef.current;
        if (!el) return;
        // scrollLeft is 0 at the inline start and negative towards the end in right-to-left.
        const pos = Math.abs(el.scrollLeft);
        const next = {
            start: pos > 1,
            end: pos + el.clientWidth < el.scrollWidth - 1,
            rtl: getComputedStyle(el).direction === "rtl",
        };
        setCues((c) =>
            c.start === next.start && c.end === next.end && c.rtl === next.rtl ? c : next
        );
    }, []);
    useLayoutEffect(() => {
        const el = listRef.current;
        if (!el) return;
        measureCues();
        el.addEventListener("scroll", measureCues, { passive: true });
        if (typeof ResizeObserver === "undefined") {
            return () => el.removeEventListener("scroll", measureCues);
        }
        const ro = new ResizeObserver(measureCues);
        ro.observe(el);
        return () => {
            el.removeEventListener("scroll", measureCues);
            ro.disconnect();
        };
    }, [measureCues]);
    // A tab's width can change without the strip's box changing (a title arrives, a count badge
    // appears, the language switches): measure again whenever the tabs do.
    useLayoutEffect(() => {
        measureCues();
    }, [measureCues, tabs]);

    // Keep the selected tab visible when the strip scrolls (many note tabs).
    useEffect(() => {
        const el = listRef.current?.querySelector<HTMLElement>(
            '[role="tab"][aria-selected="true"]'
        );
        el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }, [value, tabs.length]);

    // A mouse wheel only moves vertically, which would leave a strip with
    // many tabs (open notes) unreachable without a trackpad: turn it into a
    // sideways scroll while the strip overflows. Non-passive so it can stop
    // the page from scrolling too.
    useEffect(() => {
        const el = listRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            if (el.scrollWidth <= el.clientWidth) return;
            if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
            e.preventDefault();
            el.scrollLeft += e.deltaY;
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, []);

    const enabled = tabs.filter((t) => !t.disabled);
    // The one tab stop is the selected tab. If `value` matches none (a tab
    // just closed, a transient index) the first enabled tab takes it, so the
    // strip is never unreachable by keyboard.
    const stopId = tabs.some((t) => t.id === value) ? value : enabled[0]?.id;

    const focusTab = (id: string) =>
        requestAnimationFrame(() => {
            listRef.current
                ?.querySelector<HTMLElement>(`[role="tab"][data-tab-id="${CSS.escape(id)}"]`)
                ?.focus();
        });

    // The closed tab's node is about to go; hand focus to its neighbour
    // instead of letting it fall to <body>.
    const closeAndHandOff = (id: string) => {
        onClose?.(id);
        const at = tabs.findIndex((t) => t.id === id);
        const neighbour = [...tabs.slice(at + 1), ...tabs.slice(0, at).reverse()].find(
            (t) => !t.disabled
        );
        if (neighbour) focusTab(neighbour.id);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Delete" && onClose) {
            const focused = (e.target as HTMLElement).closest<HTMLElement>("[data-tab-id]");
            const tab = tabs.find((t) => t.id === focused?.dataset.tabId);
            if (tab?.closable) {
                e.preventDefault();
                closeAndHandOff(tab.id);
            }
            return;
        }
        // A modified arrow is an app shortcut (MIP-2708), not a move inside the strip.
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (enabled.length === 0) return;
        const idx = Math.max(
            0,
            enabled.findIndex((t) => t.id === stopId)
        );
        const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
        let next = -1;
        if (e.key === "ArrowRight") next = idx + (rtl ? -1 : 1);
        else if (e.key === "ArrowLeft") next = idx + (rtl ? 1 : -1);
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = enabled.length - 1;
        else return;
        e.preventDefault();
        next = (next + enabled.length) % enabled.length;
        const target = enabled[next];
        onChange(target.id);
        // The new tab mounts selected on the next render; focus it then.
        requestAnimationFrame(() => {
            listRef.current
                ?.querySelector<HTMLElement>(
                    `[role="tab"][data-tab-id="${CSS.escape(target.id)}"]`
                )
                ?.focus();
        });
    };

    const height = size === "sm" ? g.control.sm : g.control.md;

    const closables = onClose ? tabs.filter((t) => t.closable) : [];

    return (
        <Box sx={{ display: "flex", minWidth: 0, position: "relative" }}>
            <Box
                ref={listRef}
                aria-label={ariaLabel}
                data-overflow-end={cues.end ? "true" : undefined}
                data-overflow-start={cues.start ? "true" : undefined}
                role="tablist"
                sx={{
                    // The fade, as a mask so it works on any background: 24 px at an edge that has
                    // more tabs behind it, nothing at an edge that does not.
                    ...(cues.start || cues.end
                        ? {
                              WebkitMaskImage: cueMask(cues),
                              maskImage: cueMask(cues),
                          }
                        : null),
                    display: "flex",
                    alignItems: "stretch",
                    gap: 0.5,
                    flex: "1 1 auto",
                    minWidth: 0,
                    overflowX: "auto",
                    // The tab scrolled into view stops clear of the fade.
                    scrollPaddingInline: `${CUE_W}px`,
                    scrollbarWidth: "none",
                    "&::-webkit-scrollbar": { display: "none" },
                    ...(baseline ? { boxShadow: `inset 0 -1px 0 ${g.border.subtle}` } : null),
                }}
                onKeyDown={onKeyDown}
            >
                {tabs.map((tab) => {
                    const selected = tab.id === value;
                    const hint = tab.hint ? `${tab.title ?? ""}\n${tab.hint}` : tab.title;
                    const button = (
                        <Box
                            aria-controls={tab.panelId}
                            // The tooltip must not become the tab's name while it is open.
                            aria-labelledby={undefined}
                            aria-selected={selected}
                            component="button"
                            data-tab-id={tab.id}
                            disabled={tab.disabled}
                            role="tab"
                            tabIndex={tab.id === stopId ? 0 : -1}
                            title={appHints ? undefined : hint}
                            type="button"
                            aria-keyshortcuts={
                                tab.closable && onClose
                                    ? selected && closeShortcut
                                        ? `Delete ${closeShortcut.aria}`
                                        : "Delete"
                                    : undefined
                            }
                            sx={{
                                all: "unset",
                                boxSizing: "border-box",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 0.75,
                                height,
                                px: 1.25,
                                // A tab is a 44px tap on a touch screen (MIP-1455): the strip
                                // is that tall there, with a mouse it keeps its 28 / 32.
                                ...touchTargetSx("&"),
                                cursor: tab.disabled ? "default" : "pointer",
                                color: selected ? g.text.primary : g.text.secondary,
                                opacity: tab.disabled ? 0.5 : 1,
                                ...type("body-sm"),
                                fontWeight: selected ? 600 : 500,
                                transition: `color ${g.motion.fast} ${g.ease}`,
                                "&:focus-visible": { ...focusRing, borderRadius: g.radius.sm },
                                "&:hover": tab.disabled ? undefined : { color: g.text.primary },
                            }}
                            onClick={() => !tab.disabled && onChange(tab.id)}
                        >
                            {tab.icon && (
                                <Box
                                    sx={{
                                        display: "flex",
                                        "--Icon-color": "currentColor",
                                        "& svg": { fontSize: 16 },
                                    }}
                                    aria-hidden
                                >
                                    {tab.icon}
                                </Box>
                            )}
                            <Box
                                className="g-written-line"
                                component="span"
                                sx={{
                                    minWidth: 0,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    ...(maxLabelWidth ? { maxWidth: maxLabelWidth } : null),
                                }}
                            >
                                {tab.label}
                            </Box>
                            {tab.badge && (
                                <Box
                                    component="span"
                                    sx={{ display: "inline-flex", flexShrink: 0 }}
                                >
                                    {tab.badge}
                                </Box>
                            )}
                            {tab.count !== undefined && tab.count > 0 && (
                                <Typography
                                    component="span"
                                    sx={{
                                        ...type("caption"),
                                        minWidth: "1.125rem",
                                        height: "1.125rem",
                                        px: 0.75,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        borderRadius: g.radius.full,
                                        background: tab.attention ? g.accent.solid : g.active,
                                        color: tab.attention ? g.accent.fg : g.text.secondary,
                                    }}
                                >
                                    {tab.count > 99 ? "99+" : tab.count}
                                </Typography>
                            )}
                        </Box>
                    );
                    return (
                        <Box
                            key={tab.id}
                            role="presentation"
                            sx={{
                                position: "relative",
                                display: "flex",
                                alignItems: "center",
                                flexShrink: 0,
                                borderRadius: `${g.radius.sm} ${g.radius.sm} 0 0`,
                                "&:hover": tab.disabled ? undefined : { background: g.hover },
                                // The underline sits on the strip's baseline.
                                "&::after": {
                                    content: '""',
                                    position: "absolute",
                                    insetInline: 8,
                                    bottom: 0,
                                    height: 2,
                                    borderRadius: 2,
                                    background: selected ? g.accent.solid : "transparent",
                                },
                            }}
                        >
                            {appHints && hint ? (
                                <AppTooltip
                                    maxWidth={320}
                                    placement="bottom-start"
                                    // An element, not a string: Joy would use a string as the
                                    // tab's `aria-label`, hint and all.
                                    title={<Box sx={{ whiteSpace: "pre-line" }}>{hint}</Box>}
                                    closeOnPress
                                >
                                    {button}
                                </AppTooltip>
                            ) : (
                                button
                            )}
                            {tab.closable && onClose && (
                                <Box
                                    component="span"
                                    data-tab-close={tab.id}
                                    sx={{
                                        boxSizing: "border-box",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        width: 18,
                                        height: 18,
                                        mr: 0.75,
                                        borderRadius: g.radius.xs,
                                        cursor: "pointer",
                                        color: g.text.tertiary,
                                        "--Icon-color": "currentColor",
                                        "&:hover": { background: g.active, color: g.text.primary },
                                        // The x keeps its 18px look and is a 44 x 44 tap on a
                                        // touch screen (MIP-1455): an invisible area reaching up
                                        // and down to the strip's 44px, 20px back over the label
                                        // and the 6px of margin after it (not into the next tab).
                                        "@media (pointer: coarse)": {
                                            position: "relative",
                                            "&::after": {
                                                content: '""',
                                                position: "absolute",
                                                top: -13,
                                                bottom: -13,
                                                insetInlineStart: -20,
                                                insetInlineEnd: -6,
                                            },
                                        },
                                    }}
                                    title={
                                        selected && closeShortcut
                                            ? `${closeLabel} (${closeShortcut.text})`
                                            : closeLabel
                                    }
                                    aria-hidden
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onClose(tab.id);
                                    }}
                                >
                                    <CloseRoundedIcon sx={{ fontSize: 14 }} />
                                </Box>
                            )}
                        </Box>
                    );
                })}
            </Box>
            {closables.length > 0 && (
                <Box
                    aria-label={closeLabel}
                    role="group"
                    // Out of the way, not out of the page: each button below is clipped to a
                    // pixel until it takes focus (see `closeButtonSx`).
                    sx={{
                        position: "absolute",
                        insetBlock: 0,
                        insetInlineEnd: 0,
                        width: 0,
                        pointerEvents: "none",
                    }}
                >
                    {closables.map((tab) => {
                        const name =
                            typeof tab.title === "string" && tab.title
                                ? `${closeLabel}: ${tab.title}`
                                : closeLabel;
                        return (
                            <Box
                                key={tab.id}
                                component="button"
                                data-tab-close-button={tab.id}
                                sx={closeButtonSx}
                                tabIndex={-1}
                                type="button"
                                aria-keyshortcuts={
                                    tab.id === value ? closeShortcut?.aria : undefined
                                }
                                onClick={() => closeAndHandOff(tab.id)}
                            >
                                {/* The visible text is the accessible name (WCAG 2.5.3). */}
                                {name}
                            </Box>
                        );
                    })}
                </Box>
            )}
        </Box>
    );
};
