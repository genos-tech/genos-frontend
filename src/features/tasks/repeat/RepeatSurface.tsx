import {
    useLayoutEffect,
    useRef,
    type KeyboardEvent,
    type ReactNode,
    type RefObject,
} from "react";
import { autoUpdate, flip, offset, shift, size, useFloating } from "@floating-ui/react";
import { Box, Drawer, Modal } from "@mui/joy";

import {
    FENCE,
    MODAL_FRAME_DEFAULT_Z_INDEX,
    MODAL_FRAME_HOST_OFFSET,
} from "../../../components/ui/modal/ModalFrame";
import { useIsMobile } from "../../../hooks/common/useIsMobile";
import { g } from "../../../theme/tokens";

type Props = {
    anchor: RefObject<HTMLElement | null>;
    label: string;
    hostZIndex?: number;
    onClose: () => void;
    children: ReactNode;
};

const EDGE = 8;

/**
 * What the Repeat panel is drawn on (MIP-4106): a card under its button, or on a phone a sheet
 * from the bottom. Both are a Joy modal underneath, so Escape and a press outside close them, the
 * keyboard stays inside, and the focus goes back to the button. It also keeps working inside
 * another dialog, whose own focus trap would pull the focus out of a plain popover.
 */
export const RepeatSurface = ({ anchor, label, hostZIndex, onClose, children }: Props) => {
    const isMobile = useIsMobile();
    const layer =
        hostZIndex != null ? hostZIndex + MODAL_FRAME_HOST_OFFSET : MODAL_FRAME_DEFAULT_Z_INDEX;
    // The "Create it" list opens over the panel, not under it.
    const layers = { zIndex: layer, "--unstable_popup-zIndex": layer + 10 };

    // As in `ModalFrame`: Escape on that open list closes the list, not the panel, and nothing
    // pressed in here reaches the task page it is a child of.
    const escapeBelongsToList = useRef(false);
    const shared = {
        ...FENCE,
        sx: layers,
        open: true,
        onKeyDownCapture: (event: KeyboardEvent) => {
            escapeBelongsToList.current =
                event.key === "Escape" &&
                event.target instanceof Element &&
                event.target.closest('[role="listbox"], [aria-expanded="true"]') !== null;
        },
        onClose: (_event: object, reason: string) => {
            if (reason === "escapeKeyDown" && escapeBelongsToList.current) return;
            onClose();
        },
    };

    if (isMobile) {
        return (
            <Drawer
                {...shared}
                anchor="bottom"
                slotProps={{
                    content: {
                        "aria-label": label,
                        sx: {
                            borderTopLeftRadius: g.radius.lg,
                            borderTopRightRadius: g.radius.lg,
                            height: "auto",
                            maxHeight: "90dvh",
                            pb: "env(safe-area-inset-bottom, 0px)",
                        },
                    },
                }}
            >
                <Box
                    sx={{
                        flexShrink: 0,
                        width: 36,
                        height: 4,
                        mt: 1,
                        mx: "auto",
                        borderRadius: g.radius.full,
                        background: g.border.strong,
                    }}
                    aria-hidden
                />
                <Box sx={{ p: 2, overflowY: "auto", overscrollBehavior: "contain" }}>
                    {children}
                </Box>
            </Drawer>
        );
    }
    return (
        <Modal {...shared} slotProps={{ backdrop: { sx: BARE_BACKDROP } }}>
            <Card anchor={anchor} label={label}>
                {children}
            </Card>
        </Modal>
    );
};

// The page stays as it is around the card; a press on it only closes the card.
const BARE_BACKDROP = { background: "none", backdropFilter: "none" };

const Card = ({ anchor, label, children }: Pick<Props, "anchor" | "label" | "children">) => {
    const { refs, floatingStyles } = useFloating({
        placement: "bottom-start",
        strategy: "fixed",
        whileElementsMounted: autoUpdate,
        middleware: [
            offset(6),
            flip({ padding: EDGE }),
            shift({ padding: EDGE, crossAxis: true }),
            size({
                padding: EDGE,
                apply: ({ elements }) => {
                    elements.floating.style.maxHeight = `calc(100dvh - ${2 * EDGE}px)`;
                },
            }),
        ],
    });
    useLayoutEffect(() => {
        refs.setReference(anchor.current);
    }, [anchor, refs]);
    return (
        <Box
            ref={refs.setFloating}
            aria-label={label}
            aria-modal="true"
            role="dialog"
            style={floatingStyles}
            tabIndex={-1}
            sx={{
                width: 380,
                maxWidth: `calc(100vw - ${2 * EDGE}px)`,
                overflowY: "auto",
                overscrollBehavior: "contain",
                p: 2,
                borderRadius: g.radius.lg,
                border: `1px solid ${g.border.subtle}`,
                background: g.surface.raised,
                boxShadow: g.shadow.lg,
                outline: "none",
            }}
        >
            {children}
        </Box>
    );
};
