import { ReactNode, SyntheticEvent, useId, useRef, useState } from "react";
import { keyframes } from "@emotion/react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Box, IconButton, Modal, ModalDialog } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { focusRing, g, type } from "../../../theme/tokens";
import { touchTargetSx } from "../touchTargets";
import { hasStandIn } from "./dialogStandIns";
import { useCoveredOverlay } from "./overlayStack";

/**
 * The one dialog frame (MIP-1125, part of MIP-1106).
 *
 * 88 files used to build their own: dark gradients that ignored the light
 * theme, a coloured glow, radius 12 / 16 / xl, each with its own shadow.
 * This is the flat version the design system settled on: a solid raised
 * surface, one thin neutral border, `radius.lg`, `shadow.lg`, and nothing
 * else. Only what is behind the dialog blurs, once.
 *
 * Layout: header (icon, title, description, close) / scrolling body /
 * footer actions. Only the body scrolls, so the actions never leave the
 * screen on a phone.
 *
 * Stacking (genos-ui rule 1): never hardcode a layer in a caller. A dialog
 * opened from a modal-hosted surface passes that host's layer as
 * `hostZIndex` (the frame lifts itself 2 above it) or an exact `zIndex`. With neither it sits at
 * 10010, where the page-level dialogs have always been.
 *
 * Events: the dialog portals to <body>, but React events still bubble
 * through the COMPONENT tree, i.e. into whatever row, bubble or editor
 * opened it. The frame therefore stops click, double-click, key, mouse,
 * pointer and touch events at its own root (see FENCE). Escape is handled by
 * Joy's Modal before it gets there.
 *
 * Releases and finger moves are stopped for React only: the browser's own
 * event goes on to `document` and `window`, where drags listen (graph lines,
 * editor table columns). Without them a drag never ends (MIP-3162).
 */

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

/** No React ancestor hears it, `document` and `window` listeners still do.
 *  React asks `isPropagationStopped` before each next handler; its own
 *  `stopPropagation` sets the same answer and also stops the browser's event. */
const stopInReact = (e: SyntheticEvent) => {
    e.isPropagationStopped = () => true;
};

/** Bubble-phase events kept inside the portal. Touch and press events too: a
 *  chat bubble's long-press (`useLongPress`) would otherwise count a finger
 *  held on a dialog button as a long-press on the message under it. (A
 *  CAPTURE handler on an ancestor still sees everything: mount the dialog
 *  outside such an element.) */
export const FENCE = {
    onClick: stop,
    onDoubleClick: stop,
    onKeyDown: stop,
    onMouseDown: stop,
    onMouseUp: stopInReact,
    onPointerDown: stop,
    onPointerUp: stopInReact,
    onTouchStart: stop,
    onTouchMove: stopInReact,
    onTouchEnd: stopInReact,
    onTouchCancel: stopInReact,
} as const;

/**
 * `sm` / `md` / `lg` are fixed widths for dialogs. `xl` is the wide tabbed
 * panel (Settings): 550 / 700 / 920 as the screen grows. `wide` is the wider
 * ladder (550 / 806 from md up) for a dialog that holds two side-by-side pickers
 * (dependencies). `profile` is the
 * 1000px profile card (project, group, team); it is built to be used with
 * `fullScreenOnMobile` (below `md` the card is the screen, with the close X as
 * the only way out), so pass both. `app` is the 1340px page-sized tool (the calendar),
 * also meant for `fullScreenOnMobile`. `canvas` is 94vw x 90vh, a fixed-height dialog for a
 * canvas that needs the room (the task graph). `fit` is as wide as its content (an image
 * lightbox), up to the screen.
 */
export type ModalFrameSize =
    | "sm"
    | "md"
    | "lg"
    | "xl"
    | "wide"
    | "profile"
    | "app"
    | "canvas"
    | "fit";

const WIDTH: Record<ModalFrameSize, number | Record<string, number | string>> = {
    sm: 400,
    md: 480,
    lg: 640,
    xl: { sm: 550, md: 700, lg: 920 },
    wide: { sm: 550, md: 806 },
    profile: { md: 1000 },
    app: { md: 1340 },
    canvas: { xs: "94vw" },
    fit: { xs: "fit-content" },
};

/** Sizes that stay a centred card on a phone: small dialogs, the task graph, the lightbox. */
const CARD_ON_PHONE: ReadonlySet<ModalFrameSize> = new Set(["sm", "canvas", "fit"]);

/** The sheet's width from `md` up: the size's own ladder without its phone steps. */
const sheetWidth = (width: number | Record<string, number | string>) => {
    if (typeof width === "number") return { xs: "100vw", md: width };
    const fromMd = Object.fromEntries(
        Object.entries(width).filter(([step]) => step !== "xs" && step !== "sm")
    );
    return { xs: "100vw", ...fromMd };
};

/** The sheet keeps clear of the home indicator, and of the keyboard when it is up (iOS does
 *  not resize the layout viewport; `useKeyboardInset` publishes `--keyboard-inset`). */
const SHEET_BOTTOM = "max(env(safe-area-inset-bottom, 0px), var(--keyboard-inset, 0px))";

/** Where page-level dialogs have always sat. */
export const MODAL_FRAME_DEFAULT_Z_INDEX = 10010;
/** Joy's own modal layer, below which its default popup rule is already right. */
const JOY_MODAL_LAYER = 1300;
/** Lift over a host's layer: clears the host dialog and its dropdown (host + 1). */
export const MODAL_FRAME_HOST_OFFSET = 2;

const enter = keyframes`
    from { opacity: 0; transform: translate(-50%, calc(-50% + 6px)) scale(0.98); }
    to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
`;

export type ModalFrameProps = {
    open: boolean;
    /** Called for Esc, a backdrop click and the close button, unless `dismissible` is false. */
    onClose: () => void;
    title: ReactNode;
    description?: ReactNode;
    /** Shown before the title; the caller picks its colour. */
    icon?: ReactNode;
    children?: ReactNode;
    /** Footer buttons. Placed at the end of the row (the left in RTL). */
    actions?: ReactNode;
    size?: ModalFrameSize;
    /**
     * A fixed height in px, for a tabbed panel that must not resize as its content changes
     * (Settings). Never taller than the screen allows; the body scrolls inside it. Not for
     * `fullScreenOnMobile` or `canvas`, which set their own.
     */
    height?: number;
    /** A header-bottom hairline, for a panel whose body is its own surface (tabs). */
    headerDivider?: boolean;
    /** Something to show between the title and the close button (a chip, say). */
    headerAccessory?: ReactNode;
    /** The body brings its own padding (tabs, a scrolling card). Default: 20px. */
    flush?: boolean;
    /**
     * The body does not scroll: it is a flex column that hands its children the room, so a
     * canvas or a grid with its own scroller can `flex: 1; minHeight: 0` (the task graph, the
     * calendar). Default: the body scrolls.
     */
    fillBody?: boolean;
    /**
     * On a phone (below `md`) the frame is a full-height sheet: the whole screen, square
     * corners, a header that stays put with the one close button, content padded off the
     * status bar, the home indicator and the keyboard (MIP-2944). Default: on for every size
     * but `sm` (confirmations and small forms stay a centred card), `canvas` and `fit`, and
     * never for an `alertdialog`. `fullScreenOnMobile` is the same switch forced on, kept for
     * the callers that already say so; `false` keeps the centred card on a phone.
     */
    fullScreenOnMobile?: boolean;
    /** Keep the frame clear of the mobile bottom tab bar (a dialog that paints over it).
     *  Not combinable with `fullScreenOnMobile`, which is the whole screen. */
    clearBottomBar?: boolean;
    /** Exact layer. Wins over the default, loses to nothing but `hostZIndex`. */
    zIndex?: number;
    /** The layer of the surface that opened this dialog; the frame sits above it. */
    hostZIndex?: number;
    /** "alertdialog" for a question that needs an answer (confirmations). */
    role?: "dialog" | "alertdialog";
    /** Show the X in the header. */
    closable?: boolean;
    /** The title is already in the phone app's bar above the page (MIP-3842): the header is not
     *  drawn, and still names the dialog. */
    headerInAppBar?: boolean;
    /**
     * This dialog owns Select / Autocomplete popups that portal to `<body>` as siblings of
     * its root, and it is raised above Joy's modal layer: write the picker layer for them
     * (Joy's own sibling rule would leave them at 1301, behind the dialog). Off by default
     * and meant for ONE surface at a time: the rule is a claim on every following sibling
     * listbox in the page, so two open surfaces that both make it fight by stylesheet
     * order (the cascade race behind the invisible-dropdown bug, fe #122). Prefer
     * `slotProps.listbox.sx.zIndex` on the component; use this only when the dialog is the
     * sole owner of the listboxes that open over it (the Genos settings over Spotlight).
     */
    ownsListboxPopups?: boolean;
    /** Accessible name of the X, when a more specific one than "Close" exists. */
    closeLabel?: string;
    /** False while work is under way: Esc, the backdrop and the X do nothing. */
    dismissible?: boolean;
    /** Free-form marker for tests and styling hooks (e.g. "danger"). */
    tone?: string;
};

export const ModalFrame = ({
    open,
    onClose,
    title,
    description,
    icon,
    children,
    actions,
    size = "md",
    height,
    headerDivider = false,
    headerAccessory,
    flush = false,
    fillBody = false,
    fullScreenOnMobile,
    clearBottomBar = false,
    zIndex,
    hostZIndex,
    role = "dialog",
    closable = true,
    headerInAppBar = false,
    ownsListboxPopups = false,
    closeLabel,
    dismissible = true,
    tone,
}: ModalFrameProps) => {
    const { t } = useTranslation();
    const titleId = useId();
    const descriptionId = useId();
    const escapeBelongsToPopup = useRef(false);

    const inset = "calc(100vw - 24px)";
    // The card is centred, so it keeps the same room above and below: at least 16px, and on an
    // installed iPhone app also the status bar (`--app-top-inset`, MIP-1665), twice, because
    // what is taken off the top is taken off the bottom as well.
    const inner = "calc(100dvh - 32px - 2 * var(--app-top-inset))";
    const width = WIDTH[size];
    // The most the inset card may stand, and its height when the caller fixes one.
    const insetMax = clearBottomBar
        ? {
              xs: "calc(100dvh - max(var(--mobile-bottom-inset, 60px) + 24px, 2 * var(--app-top-inset) + 24px))",
              sm: inner,
          }
        : { xs: inner, sm: inner };
    const fixed = (max: string) => `min(${height}px, ${max})`;
    const sheet = fullScreenOnMobile ?? (role !== "alertdialog" && !CARD_ON_PHONE.has(size));
    const sizing = sheet
        ? {
              // Below `md` the card IS the screen; from `md` up it is the
              // centered card again.
              width: sheetWidth(width),
              maxWidth: { xs: "100vw", md: inset },
              height: { xs: "100dvh", md: height != null ? fixed(inner) : "auto" },
              maxHeight: { xs: "100dvh", md: inner },
              m: { xs: 0, md: "auto" },
          }
        : {
              width: { xs: inset, ...(typeof width === "number" ? { sm: width } : width) },
              maxWidth: inset,
              maxHeight: clearBottomBar ? insetMax : inner,
              ...(height != null && {
                  height: { xs: fixed(insetMax.xs), sm: fixed(insetMax.sm) },
              }),
          };

    const layer =
        hostZIndex != null
            ? hostZIndex + MODAL_FRAME_HOST_OFFSET
            : (zIndex ?? MODAL_FRAME_DEFAULT_Z_INDEX);

    // Read while mounting, when the loading frame this replaces is still there (MIP-2815).
    // Once closed, the next open fades in as usual.
    const [replacesStandIn, setReplacesStandIn] = useState(() => open && hasStandIn(layer));
    if (replacesStandIn && !open) setReplacesStandIn(false);

    // Under another overlay this one's blur is wasted work on every frame the top one draws
    // (MIP-2556).
    const covered = useCoveredOverlay(open, layer);

    return (
        <Modal
            data-covered={covered || undefined}
            open={open}
            slotProps={{
                backdrop: {
                    sx: {
                        backgroundColor: g.scrim,
                        // Joy's backdrop blurs by default (8px): off, or the page is blurred
                        // twice on every frame (MIP-2563). The one blur is the root's.
                        backdropFilter: "none",
                    },
                },
            }}
            sx={{
                zIndex: layer,
                // Joy pins the pickers a dialog opens to calc(modal + 1);
                // keep them above this layer too. Select and Autocomplete
                // listboxes portal to <body> as SIBLINGS of this root, so the
                // variable also has to be written for them (Joy's own rule
                // does exactly that, with the default layer); the inline popups
                // inherit it from the root. The sibling rule is opt-in
                // (`ownsListboxPopups`): it is a global claim on every listbox.
                "--unstable_popup-zIndex": layer + 10,
                ...(ownsListboxPopups &&
                    layer > JOY_MODAL_LAYER && {
                        '& ~ [role="listbox"]': { "--unstable_popup-zIndex": layer + 10 },
                    }),
                // The blur lives on the root; Joy's Backdrop slot paints the dim.
                backdropFilter: covered ? "none" : "blur(4px)",
                backgroundColor: "transparent",
            }}
            {...FENCE}
            // Escape on an open Select / Autocomplete list closes the list, not the dialog
            // (MIP-1215). The list portals out of the dialog but is its child in the React
            // tree, so the same keydown also reaches this Modal. Whether the key belongs to a
            // list is read in the CAPTURE phase, before the list handles it and closes
            // (afterwards the DOM already says "closed").
            onClose={(_event, reason) => {
                if (reason === "escapeKeyDown" && escapeBelongsToPopup.current) {
                    escapeBelongsToPopup.current = false;
                    return;
                }
                if (dismissible) onClose();
            }}
            onKeyDownCapture={(event) => {
                escapeBelongsToPopup.current =
                    event.key === "Escape" &&
                    event.target instanceof Element &&
                    event.target.closest('[role="listbox"], [aria-expanded="true"]') !== null;
            }}
        >
            <ModalDialog
                aria-describedby={description != null ? descriptionId : undefined}
                aria-labelledby={titleId}
                data-tone={tone}
                role={role}
                sx={{
                    p: 0,
                    gap: 0,
                    ...(sheet && {
                        // A sheet's content stays off the home indicator, the keyboard and, in
                        // landscape, the notch.
                        paddingBottom: { xs: SHEET_BOTTOM, md: 0 },
                        paddingInline: {
                            xs: "env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px)",
                            md: 0,
                        },
                    }),
                    ...sizing,
                    ...(size === "canvas" && { height: "90vh" }),
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    // Flat: solid surface, one thin line, no gradient, no glow.
                    background: g.surface.raised,
                    border: sheet
                        ? { xs: "none", md: `1px solid ${g.border.default}` }
                        : `1px solid ${g.border.default}`,
                    borderRadius: sheet ? { xs: 0, md: g.radius.lg } : g.radius.lg,
                    boxShadow: g.shadow.lg,
                    color: g.text.primary,
                    fontFamily: g.font.body,
                    textAlign: "start",
                    animation: replacesStandIn ? "none" : `${enter} ${g.motion.base} ${g.easeOut}`,
                    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                }}
            >
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 1.5,
                        px: 2.5,
                        // A card that IS the screen reaches under the status bar: its header starts
                        // below it (MIP-1665).
                        pt: sheet ? { xs: "calc(20px + var(--app-top-inset))", md: 2.5 } : 2.5,
                        pb: headerDivider ? 1.5 : 1,
                        flexShrink: 0,
                        ...(headerDivider && { borderBottom: `1px solid ${g.border.subtle}` }),
                        ...(headerInAppBar && { display: "none" }),
                    }}
                >
                    {icon && (
                        <Box
                            aria-hidden="true"
                            sx={{
                                display: "flex",
                                flexShrink: 0,
                                mt: "2px",
                                "& svg": { fontSize: 20 },
                            }}
                        >
                            {icon}
                        </Box>
                    )}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box
                            component="h2"
                            id={titleId}
                            sx={{
                                ...type("title-lg"),
                                m: 0,
                                color: g.text.primary,
                                overflowWrap: "anywhere",
                                textWrap: "balance",
                                // A profile title is "<kind> - <name>": Japanese and
                                // Chinese break at its spaces, not inside a word
                                // (MIP-3195). A name too long for a line still breaks.
                                ...(size === "profile" && { wordBreak: "keep-all" }),
                            }}
                        >
                            {title}
                        </Box>
                        {description != null && (
                            <Box
                                id={descriptionId}
                                sx={{
                                    ...type("body-sm"),
                                    mt: 0.5,
                                    color: g.text.secondary,
                                    overflowWrap: "anywhere",
                                }}
                            >
                                {description}
                            </Box>
                        )}
                    </Box>
                    {Boolean(headerAccessory) && (
                        <Box sx={{ display: "flex", flexShrink: 0, alignItems: "center" }}>
                            {headerAccessory}
                        </Box>
                    )}
                    {closable && (
                        <IconButton
                            aria-label={closeLabel ?? t.common.actions.close}
                            color="neutral"
                            disabled={!dismissible}
                            size="sm"
                            variant="plain"
                            sx={{
                                flexShrink: 0,
                                mt: "-4px",
                                // A 44px target on a touch screen (MIP-1319).
                                ...touchTargetSx("&"),
                                color: g.text.secondary,
                                "&:hover": { background: g.hover, color: g.text.primary },
                                "&:focus:not(:focus-visible)": { outline: "none" },
                                "&:focus-visible": focusRing,
                            }}
                            onClick={onClose}
                        >
                            <CloseRoundedIcon />
                        </IconButton>
                    )}
                </Box>

                {children != null && (
                    <Box
                        sx={{
                            px: flush ? 0 : 2.5,
                            py: flush ? 0 : 1,
                            flex: "1 1 auto",
                            minHeight: 0,
                            ...(fillBody
                                ? { display: "flex", flexDirection: "column", overflow: "hidden" }
                                : { overflowY: "auto", overscrollBehavior: "contain" }),
                            // Tall and short tabs share one width: the scrollbar's room is
                            // kept whether it shows or not.
                            ...(height != null && !fillBody && { scrollbarGutter: "stable" }),
                        }}
                    >
                        {children}
                    </Box>
                )}

                {actions != null && (
                    <Box
                        // Full width, one under the other, inside the phone app (MIP-3842).
                        data-frame-actions=""
                        sx={{
                            display: "flex",
                            justifyContent: "flex-end",
                            flexWrap: "wrap",
                            gap: 1,
                            px: 2.5,
                            pt: 1.5,
                            pb: 2.5,
                            flexShrink: 0,
                        }}
                    >
                        {actions}
                    </Box>
                )}
            </ModalDialog>
        </Modal>
    );
};
