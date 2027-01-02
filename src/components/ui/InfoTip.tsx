import {
    cloneElement,
    FocusEvent,
    KeyboardEvent,
    MouseEvent,
    PointerEvent,
    ReactElement,
    ReactNode,
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";
import { Box } from "@mui/joy";
import type { SxProps } from "@mui/joy/styles/types";

import { focusRing, g } from "../../theme/tokens";
import { AppTooltip, type AppTooltipProps } from "./AppTooltip";

const HOVER_DELAY_MS = 200;

type Props = {
    /** What the thing is and where it comes from. Already localized. */
    title: ReactNode;
    /** Said instead of `title` when the keyboard opens it: a row's one Tab stop says what the
     *  other marks of the row would. */
    focusTitle?: ReactNode;
    /** For a trigger with no words of its own (a bar, a square, an icon button): what it is,
     *  read out. */
    label?: string;
    /** Text that needs explaining: drawn as a dotted-underlined trigger. */
    children?: ReactNode;
    /** Instead of `children`: an existing control (a button) that gets the explanation. */
    control?: ReactElement<Record<string, unknown>>;
    /** A tap or Enter shows the tooltip. False for a control whose tap already does something. */
    pressOpens?: boolean;
    /** Draw the dotted underline under a text trigger. */
    underline?: boolean;
    /** The trigger's place in the Tab order (a row's one Tab stop passes -1 to the others). */
    tabIndex?: number;
    placement?: AppTooltipProps["placement"];
    /** Layout of the text trigger. */
    sx?: SxProps;
};

/** `:focus-visible` says the focus came from the keyboard. */
const keyboardFocused = (el: Element): boolean => {
    try {
        return el.matches(":focus-visible");
    } catch {
        return true;
    }
};

/**
 * The app tooltip for words and figures a person has not met before (MIP-3132). It opens on
 * hover, on keyboard focus and on a tap (Joy's own long-press closes after 1.5 s, too short to
 * read), and closes on Escape, on leaving, or on a tap elsewhere. A mouse click or a tap also
 * reaches whatever is underneath (a row still gets picked); Enter stays on the trigger. A row
 * with its own keys finds the trigger by `data-infotip`.
 */
export const InfoTip = ({
    title,
    focusTitle,
    label,
    children,
    control,
    pressOpens = true,
    underline = true,
    tabIndex = 0,
    placement = "top",
    sx,
}: Props) => {
    const [open, setOpen] = useState(false);
    const [byKeys, setByKeys] = useState(false);
    const pointer = useRef("");
    const trigger = useRef<Element | null>(null);
    const now = useCallback((next: boolean) => setOpen(next), []);
    // A tap also sends made-up mouse events (over, out): they must not close what it opened.
    const fromHover = useCallback((next: boolean) => {
        if (pointer.current === "touch" || pointer.current === "pen") return;
        if (next) setByKeys(false);
        setOpen(next);
    }, []);

    // A tap elsewhere closes it: a touch browser may never move the focus.
    useEffect(() => {
        if (!open) return;
        const outside = (e: Event) => {
            if (!trigger.current?.contains(e.target as Node)) now(false);
        };
        // Captured: a dialog keeps presses inside it from reaching `document`.
        document.addEventListener("pointerdown", outside, true);
        return () => document.removeEventListener("pointerdown", outside, true);
    }, [open, now]);

    const own = (control?.props ?? {}) as Record<string, ((e: never) => void) | undefined>;
    // From the keyboard it only opens (focus may have opened it already); Escape closes.
    const fromKeyboard = (e: MouseEvent | KeyboardEvent) => {
        e.stopPropagation();
        trigger.current = e.currentTarget;
        setByKeys(true);
        now(true);
    };
    const handlers = {
        onPointerEnter: (e: PointerEvent) => {
            own.onPointerEnter?.(e as never);
            pointer.current = e.pointerType;
        },
        onPointerDown: (e: PointerEvent) => {
            own.onPointerDown?.(e as never);
            pointer.current = e.pointerType;
            trigger.current = e.currentTarget;
        },
        onFocus: (e: FocusEvent) => {
            own.onFocus?.(e as never);
            trigger.current = e.currentTarget;
            if (!keyboardFocused(e.currentTarget)) return;
            setByKeys(true);
            now(true);
        },
        onBlur: (e: FocusEvent) => {
            own.onBlur?.(e as never);
            setByKeys(false);
            now(false);
        },
        onClick: (e: MouseEvent) => {
            // `detail` 0 is a keyboard activation; a mouse already sees the hover.
            if (!pressOpens) now(false);
            else if (e.detail === 0) fromKeyboard(e);
            else if (pointer.current !== "mouse") {
                trigger.current = e.currentTarget;
                setByKeys(false);
                now(!open);
            }
            own.onClick?.(e as never);
        },
        onKeyDown: (e: KeyboardEvent) => {
            own.onKeyDown?.(e as never);
            if (e.key === "Escape" && open) {
                // Only the tooltip closes, not the dialog around it.
                e.preventDefault();
                e.stopPropagation();
                now(false);
            } else if (!control && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                fromKeyboard(e);
            }
        },
    };

    const text = (
        <Box
            component="span"
            sx={{
                display: "block",
                px: 0.5,
                py: 0.25,
                whiteSpace: "pre-line",
                fontWeight: 400,
            }}
        >
            {(byKeys && focusTitle) || title}
        </Box>
    );

    return (
        <AppTooltip
            enterDelay={HOVER_DELAY_MS}
            maxWidth={300}
            open={open}
            placement={placement}
            title={text}
            viewportPadding={8}
            describeChild
            disableFocusListener
            disableTouchListener
            // The mouse: Joy opens on hover and keeps it while the pointer is on the text.
            onOpenChange={fromHover}
        >
            {control ? (
                cloneElement(control, label ? { ...handlers, "aria-label": label } : handlers)
            ) : (
                <Box
                    aria-label={label}
                    component="span"
                    data-infotip={typeof title === "string" ? title : ""}
                    role={label ? "img" : "button"}
                    tabIndex={tabIndex}
                    sx={{
                        cursor: "help",
                        borderRadius: g.radius.xs,
                        ...(underline && !label
                            ? {
                                  textDecorationLine: "underline",
                                  textDecorationStyle: "dotted",
                                  textDecorationColor: g.text.tertiary,
                                  textUnderlineOffset: "3px",
                              }
                            : null),
                        "&:focus-visible": focusRing,
                        touchAction: "manipulation",
                        ...(sx as object),
                    }}
                    {...handlers}
                >
                    {children}
                </Box>
            )}
        </AppTooltip>
    );
};
