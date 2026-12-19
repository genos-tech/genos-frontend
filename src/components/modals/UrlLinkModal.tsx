import { Suspense } from "react";
import LaunchRoundedIcon from "@mui/icons-material/LaunchRounded";
import { IconButton, Modal, ModalClose, ModalDialog, Stack } from "@mui/joy";
import { Socket } from "socket.io-client";

import { ScreenLoadFailed } from "../../components/ui/feedback/ScreenLoadFailed";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { ProjectManagementState } from "../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { NoteManagementState } from "../../hooks/notes/useNoteManagement";
import { SprintMilestoneManagementState } from "../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { UseTodoGroupsState } from "../../hooks/useTodoGroups";
import { useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";
import { UserProps } from "../../types/admin";
import { ModalTarget } from "../../utils/parseInternalUrl";
import { lazyScreen } from "../../utils/preloadableLazy";
import { AppTooltip } from "../ui/AppTooltip";
import { Spinner } from "../ui/feedback/Skeleton";
import { MODAL_CHROME_EDGE, MODAL_CHROME_GAP, modalChromeVarsSx } from "../ui/modal/modalChrome";
import { useCoveredOverlay } from "../ui/modal/overlayStack";
import { NoteModalHostZIndexProvider } from "./noteModalHostZIndex";

// Lazy on purpose: these views transitively import the chat panes,
// task preview and note editor — the whole BlockNote stack (~900 kB
// gzipped vendor-editor chunk). UrlLinkModal itself is imported
// eagerly by App, so static view imports would pin all of that into
// the initial entry chunk even though a view only ever renders after
// the user clicks an internal link.
const ModalChatView = lazyScreen(
    () => import("./views/ModalChatView").then((m) => ({ default: m.ModalChatView })),
    ScreenLoadFailed
);
const ModalMilestoneView = lazyScreen(
    () => import("./views/ModalMilestoneView").then((m) => ({ default: m.ModalMilestoneView })),
    ScreenLoadFailed
);
const ModalNoteView = lazyScreen(
    () => import("./views/ModalNoteView").then((m) => ({ default: m.ModalNoteView })),
    ScreenLoadFailed
);
const ModalTaskView = lazyScreen(
    () => import("./views/ModalTaskView").then((m) => ({ default: m.ModalTaskView })),
    ScreenLoadFailed
);
const ModalTodoView = lazyScreen(
    () => import("./views/ModalTodoView").then((m) => ({ default: m.ModalTodoView })),
    ScreenLoadFailed
);

const ViewLoadingFallback = () => (
    <Stack sx={{ alignItems: "center", flex: 1, justifyContent: "center" }}>
        <Spinner size="md" />
    </Stack>
);

// Shared look for chrome that floats over whichever view is mounted: a flat
// raised chip with one thin line, so it stays legible against the header (or
// the content) scrolling underneath it, in both color schemes (tokens switch
// with the mode; a hardcoded white-on-white once made the X vanish in dark).
const floatingChromeSx = {
    zIndex: 2,
    // 36px with a mouse, 44px on a touch screen (`--modal-chrome-size`, published on the
    // dialog below): Joy sizes an IconButton from `--IconButton-size`.
    "--IconButton-size": "var(--modal-chrome-size)",
    minWidth: "var(--modal-chrome-size)",
    minHeight: "var(--modal-chrome-size)",
    backgroundColor: g.surface.raised,
    border: `1px solid ${g.border.default}`,
    color: g.text.secondary,
    "&:hover": {
        backgroundColor: g.hover,
        color: g.text.primary,
    },
} as const;

type UrlLinkModalProps = {
    target: ModalTarget | null;
    onClose: () => void;
    // Swap this preview for the target's own page. Rendered as a button
    // beside the ✕ when present, and absent for previews whose opener
    // didn't supply one (a link clicked in a chat message: the user is
    // reading that chat and the link itself is the way to the page).
    // It's the discoverable twin of ⌘/Ctrl-clicking a Spotlight result,
    // which skips the preview and navigates outright.
    onOpenFullPage?: () => void;
    accessToken: string | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
    useCM: ChatManagementState;
    useTM: TaskManagementState;
    usePM: ProjectManagementState;
    useNM: NoteManagementState;
    useSM?: SprintMilestoneManagementState;
    useTG: UseTodoGroupsState;
    // Stacking override. Defaults to 10020, the chat-message link case.
    // The Spotlight overlay sits at 13100, so the preview opened from a
    // citation inside an answer must pass a higher value (e.g. 13200)
    // to render above the Spotlight sheet.
    zIndex?: number;
};

// Global preview modal for internal links clicked inside chat messages.
// MUI Joy's Modal handles click-outside-to-close and Escape natively
// via `onClose`. Sizing is viewport-relative so the dialog stays usable
// on a wide range of screen sizes without overflowing.
export const UrlLinkModal = (props: UrlLinkModalProps) => {
    const { t } = useTranslation();
    const { target, onClose, onOpenFullPage, zIndex, useTG, ...rest } = props;
    const effectiveZIndex = zIndex ?? 10020;
    // Every preview on a phone takes the whole screen, with the safe-area padding (MIP-2944):
    // as a centred card (88vh x 92vw, 20px corners) it left a strip of backdrop above and below
    // it and 20px at each side, on a screen that has none to spare.
    const isMobile = useIsMobile();
    const fullScreen = isMobile && target !== null;
    // Registered so that an overlay under this preview stops blurring (MIP-2556).
    const covered = useCoveredOverlay(target !== null, effectiveZIndex);
    // The ✕ (and the full-page button) sit in the dialog's top corner; a full-screen dialog starts
    // under the status bar, so they start below it (MIP-1665).
    const chromeTop = fullScreen
        ? `calc(${MODAL_CHROME_EDGE}px + var(--app-top-inset))`
        : MODAL_CHROME_EDGE;

    const renderBody = () => {
        if (!target) return null;
        if (target.kind === "chatMain" || target.kind === "chatThread") {
            // `hostZIndex` lets the thread header lift its MoreMenu +
            // ThreadAskModal above this dialog (they portal to body at
            // layers below it otherwise).
            return <ModalChatView hostZIndex={effectiveZIndex} target={target} {...rest} />;
        }
        if (target.kind === "task") {
            // `hostZIndex` tells the preview it's modal-hosted (header
            // actions adapt) and what layer overlays it spawns (the task
            // diagram) must stack above — see diagramZIndex.ts.
            return (
                <ModalTaskView
                    hostZIndex={effectiveZIndex}
                    target={target}
                    onClose={onClose}
                    {...rest}
                />
            );
        }
        if (target.kind === "milestone") {
            return (
                <ModalMilestoneView
                    hostZIndex={effectiveZIndex}
                    target={target}
                    onClose={onClose}
                    {...rest}
                />
            );
        }
        if (target.kind === "todo") {
            // Narrower prop set than the other views on purpose — the
            // todo pane renders against the shared useTG, not the
            // task/project/note management states.
            return (
                <ModalTodoView
                    accessToken={rest.accessToken}
                    hostZIndex={effectiveZIndex}
                    myself={rest.myself}
                    setMyself={rest.setMyself}
                    socket={rest.socket}
                    target={target}
                    useCM={rest.useCM}
                    useTEM={rest.useTEM}
                    useTG={useTG}
                    useUISM={rest.useUISM}
                    onClose={onClose}
                />
            );
        }
        if (
            target.kind === "myNote" ||
            target.kind === "sharedNote" ||
            target.kind === "teamNote" ||
            target.kind === "taskNote" ||
            target.kind === "chatNote"
        ) {
            return (
                <ModalNoteView
                    hostZIndex={effectiveZIndex}
                    target={target}
                    onClose={onClose}
                    {...rest}
                />
            );
        }
        return null;
    };

    // Backdrop matches Joy's default modal scrim but a touch deeper so
    // the dialog reads as floating over the chat. The dialog itself
    // borrows the bubble-style soft shadow + 20px corner radius from
    // elsewhere in the app so the preview doesn't look like a foreign
    // OS dialog.
    return (
        <Modal
            data-covered={covered || undefined}
            open={target !== null}
            slotProps={{
                backdrop: {
                    sx: {
                        // No blur, and said out loud because Joy's default is one (MIP-3408). Chrome
                        // blurs the whole screen again on every frame anything behind it moves, and
                        // an "online" dot pulses all the time: the GPU was fully busy and a third
                        // of the frames were dropped with a note just lying open.
                        backdropFilter: "none",
                        backgroundColor: g.scrim,
                    },
                },
            }}
            sx={{
                zIndex: effectiveZIndex,
                // Joy pins Select/Autocomplete listbox popups to
                // calc(theme.zIndex.modal + 1) ≈ 1301 and does NOT track the
                // raised `zIndex` above. Left as-is, the task/milestone
                // autocompletes rendered inside these views (assignee,
                // reporter, project, priority, effort, status, sprint…) open
                // at ~1301 — far *behind* this modal — and appear empty. This
                // is exactly what a user opening a task from the task diagram
                // hits: the picker dropdowns show nothing. Re-stamp the var on
                // the modal root (inline listboxes inherit it) and on sibling
                // portaled listboxes so the popups render above the dialog.
                "--unstable_popup-zIndex": effectiveZIndex + 10,
                '& ~ [role="listbox"]': { "--unstable_popup-zIndex": effectiveZIndex + 10 },
            }}
            onClose={onClose}
        >
            <ModalDialog
                // `fullscreen` pins the dialog to all four edges of the modal
                // root, so no height / width / centring transform is set for it.
                layout={fullScreen ? "fullscreen" : "center"}
                sx={{
                    // The chrome's size and the room a hosted header keeps for it: the views
                    // inside read these variables (ui/modal/modalChrome).
                    ...modalChromeVarsSx,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    p: 0,
                    ...(fullScreen
                        ? {
                              // The card's border, radius and shadow only read as a card
                              // when something shows around it. Joy's fullscreen layout
                              // already zeroes border and radius; the shadow is ours.
                              boxShadow: "none",
                              // Joy modals paint over the tab bar and the keyboard: keep
                              // the content off the home indicator, and off the keyboard
                              // when it is up (iOS doesn't resize the layout viewport).
                              paddingBottom:
                                  "max(env(safe-area-inset-bottom, 0px), var(--keyboard-inset, 0px))",
                              // The dialog covers the whole screen, status bar included: its
                              // content and the ✕ below start under it (MIP-1665).
                              paddingTop: "var(--app-top-inset)",
                          }
                        : {
                              border: `1px solid ${g.border.default}`,
                              borderRadius: g.radius.lg,
                              boxShadow: g.shadow.lg,
                              // Centred, so what the status bar takes off the top comes off the
                              // bottom too (MIP-1665): 88vh alone left the card 52px from the top
                              // on a phone whose status bar is 62px.
                              height: "min(900px, 88vh, calc(100dvh - 24px - 2 * var(--app-top-inset)))",
                              width: "min(1200px, 92vw)",
                          }),
                }}
            >
                {/* Both labels open BELOW their button: this chrome is
                    flush against the dialog's top edge, so the default
                    `top` placement would float the label off the dialog
                    and over the backdrop. Portaled at the theme's 13300
                    tooltip token, which clears every dialog level this
                    modal is opened at (10020 … 13200). */}
                {onOpenFullPage && (
                    <AppTooltip placement="bottom" title={t.common.modalView.openFullPage}>
                        <IconButton
                            aria-label={t.common.modalView.openFullPage}
                            size="md"
                            variant="plain"
                            sx={{
                                ...floatingChromeSx,
                                // Immediately left of the ✕ (its edge distance + its
                                // width + a gap). Both sit in the same corner the
                                // views keep clear for chrome.
                                position: "absolute",
                                right: `calc(${MODAL_CHROME_EDGE}px + var(--modal-chrome-size) + ${MODAL_CHROME_GAP}px)`,
                                top: chromeTop,
                            }}
                            onClick={onOpenFullPage}
                        >
                            <LaunchRoundedIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                    </AppTooltip>
                )}
                <AppTooltip placement="bottom" title={t.common.actions.close}>
                    <ModalClose
                        // Joy ships the ✕ with no accessible name, and a
                        // tooltip is only a description — so name it here
                        // too, matching the label the tooltip shows.
                        aria-label={t.common.actions.close}
                        sx={{
                            ...floatingChromeSx,
                            right: MODAL_CHROME_EDGE,
                            top: chromeTop,
                        }}
                    />
                </AppTooltip>
                {/* The layer this preview is at, for the dialogs opened from inside it (the
                    image lightbox, the note dialogs): they stack above it, not behind it. */}
                <NoteModalHostZIndexProvider value={effectiveZIndex}>
                    <Suspense fallback={<ViewLoadingFallback />}>{renderBody()}</Suspense>
                </NoteModalHostZIndexProvider>
            </ModalDialog>
        </Modal>
    );
};
