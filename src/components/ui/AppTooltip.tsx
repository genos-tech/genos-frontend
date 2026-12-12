import {
    cloneElement,
    createContext,
    PointerEvent,
    ReactElement,
    ReactNode,
    useContext,
    useMemo,
    useState,
} from "react";
import { Tooltip } from "@mui/joy";

import { purplePalette } from "../../theme/purplePalette";

type Placement =
    | "top"
    | "top-start"
    | "top-end"
    | "bottom"
    | "bottom-start"
    | "bottom-end"
    | "left"
    | "left-start"
    | "left-end"
    | "right"
    | "right-start"
    | "right-end";

export type AppTooltipProps = {
    /** Tooltip body. Must already be localized (i.e. read from `t.*`). */
    title: ReactNode;
    /** Single React element trigger — same constraint Joy's <Tooltip> has. */
    children: ReactElement;
    placement?: Placement;
    /**
     * Most tooltips in this app point at their trigger, so this defaults
     * to `true` — EXCEPT with `surface="none"`, where the wrapper has no
     * surface for the arrow to be an arrow of and drawing one puts a bare
     * untinted wedge under a card that paints itself. There it defaults to
     * whether you passed `arrowColor`, which is the only way anything here
     * can know what color the card's edge is.
     */
    arrow?: boolean;
    /** Joy's Tooltip size token. Default `"sm"`. */
    size?: "sm" | "md" | "lg";
    /** Forwarded to Joy. Default `false` — most tooltips are interactive-on-hover only. */
    open?: boolean;
    /**
     * Force the tooltip shut while another surface owns the user's
     * attention (an open menu, say) WITHOUT giving up normal hover
     * behaviour the rest of the time.
     *
     * Use this instead of `open={someCondition ? false : undefined}`.
     * That idiom flips the tooltip between controlled (`false`) and
     * uncontrolled (`undefined`) as the condition changes, which is
     * exactly what MUI warns about: "A component is changing the
     * uncontrolled open state of Tooltip to be controlled." Passing a
     * boolean here keeps `open` defined for the component's whole
     * lifetime, so control never switches.
     */
    suppressed?: boolean;
    /**
     * Pressing the trigger closes the tooltip until the pointer comes back. For a tab or a
     * switch: what the press shows is under it, and the tooltip would lie over that.
     */
    closeOnPress?: boolean;
    /** ms before the tooltip opens on hover. Forwarded to Joy. */
    enterDelay?: number;
    /** Keep the trigger's own accessible name: the text describes it instead of replacing it. */
    describeChild?: boolean;
    /** Skip the hover listener entirely (useful when `title` may be empty). */
    disableHoverListener?: boolean;
    /** Joy's focus and touch listeners; turn off when the caller drives `open` itself. */
    disableFocusListener?: boolean;
    disableTouchListener?: boolean;
    /** Joy's hover (or other) listener asks to open or close: for a caller that drives `open`. */
    onOpenChange?: (open: boolean) => void;
    /**
     * Cap the width so a long sentence wraps instead of spanning the
     * viewport. A real layout decision, which is why it is a prop and not
     * something to reach for `sx` over.
     */
    maxWidth?: number | "none";
    /**
     * `"chip"` (default) is the design-system surface. `"none"` is for a
     * hover CARD — a `title` that paints its own panel — where the
     * tooltip's own background would stack a second surface behind it.
     */
    surface?: "chip" | "none";
    /**
     * Point the arrow at a self-painted card's surface color. Only
     * meaningful with `surface="none"`, where nothing else can know it.
     */
    arrowColor?: string;
    /**
     * Keep the popup this many px inside the viewport edges (shifts it along
     * the edge when the anchor is near one). Default: Popper's own 0.
     */
    viewportPadding?: number;
};

/**
 * `true` inside: tooltips are not mounted yet, only their triggers, under the name the tooltip
 * would give them. For a surface with hundreds of tooltips nobody has pointed at (the task
 * graph, MIP-3191). Turning it off REMOUNTS each trigger, so do it before a press can start.
 */
// eslint-disable-next-line react-refresh/only-export-components
export const TooltipHoldContext = createContext(false);

const LIGHT = purplePalette.light;
const DARK = purplePalette.dark;

/**
 * Canonical tooltip for the app. Bakes in the design-system style so every
 * site uses the same purple-tinted, outlined chip, and so "is this the app's
 * tooltip or the browser's" is answered by one grep.
 *
 * `title` MUST be already-localized text. Pass `t.foo.bar` from
 * `useTranslation()`, not a string literal.
 *
 * The light/dark split is a CSS ancestor selector rather than
 * `useColorScheme()`, which is not a style preference: that hook THROWS
 * without a `CssVarsProvider` above it, where Joy's own Tooltip renders
 * fine. So the design-system tooltip was the one component that could not
 * be used in a bare-rendered tree, and swapping it in broke component
 * tests that had every reason to expect a tooltip to be inert. Joy sets
 * `data-joy-color-scheme` on `<html>`, above the portal this renders into,
 * and the browser re-resolves it on repaint — see `App.css`, which leans on
 * the same attribute.
 */
export const AppTooltip = ({
    title,
    children,
    placement = "top",
    arrow,
    size = "sm",
    open,
    suppressed,
    closeOnPress = false,
    enterDelay,
    disableHoverListener,
    describeChild,
    disableFocusListener,
    disableTouchListener,
    onOpenChange,
    maxWidth,
    surface = "chip",
    arrowColor,
    viewportPadding,
}: AppTooltipProps) => {
    const held = useContext(TooltipHoldContext) && open === undefined;

    // Hover state is only tracked when the caller opted into
    // suppression; otherwise Joy manages its own and this stays unused.
    const [hoverOpen, setHoverOpen] = useState(false);
    const [pressed, setPressed] = useState(false);

    // A caller passes `open` OR `suppressed` OR neither, and which one it
    // is doesn't change over a mount — so `resolvedOpen` is defined for
    // the whole lifetime in the first two cases and undefined in the
    // third. That stability is the entire point: see `suppressed`.
    const resolvedOpen =
        open !== undefined
            ? open
            : suppressed !== undefined || closeOnPress
              ? !suppressed && !pressed && hoverOpen
              : undefined;

    const painted = surface === "chip";
    const showArrow = arrow ?? (painted || arrowColor !== undefined);

    const surfaceSx = {
        ...(painted
            ? {
                  background: LIGHT.menuBg,
                  border: `1px solid ${LIGHT.menuBorder}`,
                  borderRadius: "8px",
                  '[data-joy-color-scheme="dark"] &': {
                      background: DARK.menuBg,
                      border: `1px solid ${DARK.menuBorder}`,
                  },
              }
            : {
                  bgcolor: "transparent",
                  border: "none",
                  boxShadow: "none",
                  p: 0,
                  maxWidth: "none",
              }),
        ...(maxWidth !== undefined ? { maxWidth } : {}),
        ...(arrowColor ? { "--Tooltip-arrowColor": arrowColor } : {}),
    };

    // Given to the Tooltip's own `modifiers` prop: Joy APPENDS these to its arrow
    // and offset modifiers (Popper merges by name), while a list on
    // `slotProps.root` replaces them (MIP-3139).
    const modifiers = useMemo(
        () =>
            viewportPadding === undefined
                ? undefined
                : [
                      { name: "preventOverflow", options: { padding: viewportPadding } },
                      { name: "flip", options: { padding: viewportPadding } },
                  ],
        [viewportPadding]
    );

    const trigger = children as ReactElement<{
        onPointerDown?: (e: PointerEvent) => void;
        onPointerLeave?: (e: PointerEvent) => void;
    }>;

    if (held) {
        // What Joy puts on a shut tooltip's trigger: the text as its name. The child's own
        // label wins, as it does there.
        const named = children as ReactElement<{ "aria-label"?: string }>;
        return describeChild || typeof title !== "string" || named.props["aria-label"] != null
            ? children
            : cloneElement(named, { "aria-label": title });
    }

    return (
        <Tooltip
            arrow={showArrow}
            describeChild={describeChild}
            disableFocusListener={disableFocusListener}
            disableHoverListener={disableHoverListener}
            disableTouchListener={disableTouchListener}
            enterDelay={enterDelay}
            modifiers={modifiers}
            open={resolvedOpen}
            placement={placement}
            size={size}
            // On `slotProps.root`, NOT the Tooltip's own `sx`: Joy's Tooltip never
            // consumes `sx`, it spreads it onto the popper AND onto the child it
            // wraps (`cloneElement(child, { ...other, ...child.props })`). A child
            // with no `sx` of its own then wore the chip's border, background and
            // radius (the boxed pin in the chat row, MIP-1127); a child WITH an
            // `sx` silently dropped them. Slot props reach only the popper.
            // (Joy types `slotProps.root` as the whole PopperProps, `open` included.)
            slotProps={{ root: { sx: surfaceSx } as never }}
            title={title}
            variant={painted ? "outlined" : "plain"}
            onClose={() => {
                setHoverOpen(false);
                onOpenChange?.(false);
            }}
            onOpen={() => {
                setHoverOpen(true);
                onOpenChange?.(true);
            }}
        >
            {closeOnPress
                ? cloneElement(trigger, {
                      onPointerDown: (e: PointerEvent) => {
                          trigger.props.onPointerDown?.(e);
                          setPressed(true);
                      },
                      onPointerLeave: (e: PointerEvent) => {
                          trigger.props.onPointerLeave?.(e);
                          setPressed(false);
                      },
                  })
                : children}
        </Tooltip>
    );
};
