import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import WebRoundedIcon from "@mui/icons-material/WebRounded";
import { Box, Typography, useColorScheme } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { useUrlLinkModal } from "../../../../hooks/common/UrlLinkModalContext";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { fmt, useTranslation } from "../../../../i18n";
import { openAppUrl } from "../../../../services/notifications/openAppUrl";
import { somebodyIsHere } from "../../../../services/notifications/windowInUse";
import { g } from "../../../../theme/tokens";
import { onHtmlNoteReload } from "../services/htmlNoteReload";
import { loadHtmlNoteFrame } from "../services/loadHtmlNote";
import {
    HTML_NOTE_HERE_KEY,
    HTML_NOTE_KEY_KEY,
    HTML_NOTE_LOADED_KEY,
    HTML_NOTE_OPEN_KEY,
    HTML_NOTE_SANDBOX,
    htmlNoteKeyInit,
    htmlNoteOpenTarget,
} from "../utils/htmlNote";
import { NoteLoadState } from "./NoteLoadState";

/** How long after the frame's `load` its own document gets to say it finished loading. A document
 *  that was replaced while it parsed never says it, and one that did arrives within a task or two. */
export const HTML_NOTE_LOADED_GRACE_MS = 1500;

/** The longest the loading layer waits for that word before it shows the frame anyway (MIP-2468). */
export const HTML_NOTE_REVEAL_TIMEOUT_MS = 10_000;

type HtmlNoteViewProps = {
    noteType: number;
    noteId: number;
    title: string;
    accessToken: string | null;
    /** Only the open note's frame is mounted: a page that spins must cost one tab, not every open
     *  note's, and a page that was left behind stops running. */
    isActive: boolean;
    /** Phone: stretch to the host's leftover height (it is pinned); otherwise the frame takes a
     *  height tied to the window and the page scrolls inside it. */
    fillHeight?: boolean;
};

type Phase = "loading" | "error" | "ready";

/** The title and label row keep the note text margin; the frame itself only keeps a small margin
 *  (MIP-2315) so a page gets nearly the whole pane, which side panels need most. On a phone it keeps
 *  none (MIP-2927): the page runs edge to edge, with no side border or rounded corners. */
const TEXT_INSET = { xs: "12px", md: "var(--note-body-start, 50px)" };
const FRAME_INSET = { xs: 0, md: "16px" };

const newNonce = (): string =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;

/**
 * An HTML note (MIP-2215): one saved HTML page, read-only, in a sandboxed frame in the note pane.
 *
 * Never mounts BlockNote or Yjs: the editor panels branch to this before they build either.
 *
 * THE FRAME: `sandbox="allow-scripts"` and nothing else (an opaque origin: no cookies, storage,
 * parent DOM or popups), `src` = the page's own short-lived URL on the API host (MIP-2228: the API
 * answers it with a header CSP of its own, so the page's inline scripts run even under the app's
 * `script-src 'self'`, which a `srcdoc` frame would inherit), `referrerpolicy` none and lazy loading.
 * The app's CSP `frame-src` allows that route and nothing else. The page is untrusted: this component
 * never reads anything out of it.
 *
 * LINKS (MIP-2417, MIP-3044): the sandbox has no popups and no top navigation, so a click on a link
 * would navigate the frame itself (and the self-navigation guard below would then replace it with its
 * notice). The page's first script therefore catches a browser-made click on an `http(s)` or in-app
 * link and posts the address instead, which the API says it does with `links`; the message arrives
 * from this frame carrying the nonce, and `htmlNoteOpenTarget` checks the address again before
 * anything opens: an app route as a preview, an `http(s)` address in a new tab, nothing else.
 * Nothing is added to the sandbox. A message without the nonce is never listened to.
 *
 * SOMEBODY IS HERE (MIP-4138): the app sees no mouse or wheel inside the frame, so the page's first
 * script says, without any detail, that they moved. Without it a person who reads a long page
 * counts as away from the computer after 3 minutes. Nothing is added to the sandbox.
 *
 * THE THEME (MIP-2751): the frame's `color-scheme` is the app's theme, so the page's
 * `prefers-color-scheme` follows the app, not the system setting, and changes with it while open.
 * Nothing is sent to the page. (The app's root has the same `color-scheme` and the frame would
 * inherit it; it is said on the frame so the page does not depend on that.) When the page does not
 * share that scheme (written for white, in the dark theme) the browser paints it on opaque white;
 * when both are dark the frame is see-through, so the surface around the note shows behind a page
 * with no background of its own.
 *
 * THE URL: a signed token good for ONE frame load (and ten minutes at most), asked for with the
 * signed-in session (the note's own ACL decides). Single use is what keeps the page's own script,
 * which can read its URL, from handing it to a server of its own to learn the nonce below. So every
 * frame mount asks for a fresh URL: a tab that was left and comes back, and Reload.
 *
 * LOADING (MIP-2468): the frame is mounted at once but stays see-through under the note loader until
 * its page posts the nonce, or `HTML_NOTE_REVEAL_TIMEOUT_MS` passes. `opacity`, NEVER `visibility`:
 * in WebKit (every browser on an iPhone) a frame that was once `visibility: hidden` does not scroll
 * after it is shown, so a page could not be read past its first screen (MIP-2948). The loader lies
 * over the frame and takes the taps meanwhile. The loader is ONE element from the URL request to that moment, so its delayed dots never
 * restart and the caption is announced once.
 *
 * SELF-NAVIGATION: CSP cannot stop a frame from navigating itself, so a page could swap itself for a
 * look-alike sign-in page. The frame is therefore watched. A second `load` means it navigated after
 * loading; a `load` that our own document never confirmed (the server's first script posts the nonce
 * we were given) means it navigated while parsing. Either way the frame is REMOVED and replaced by a
 * notice with Reload, so a replacement page is never left on screen. The request the navigation made
 * cannot be recalled: the label and this notice are the mitigation, as the plan says.
 */
export const HtmlNoteView = ({
    noteType,
    noteId,
    title,
    accessToken,
    isActive,
    fillHeight = false,
}: HtmlNoteViewProps) => {
    const { t } = useTranslation();
    const { mode, systemMode } = useColorScheme();
    const theme = (mode === "system" ? systemMode : mode) ?? "light";
    const [phase, setPhase] = useState<Phase>("loading");
    const [page, setPage] = useState<{
        url: string;
        nonce: string;
        rev: number;
        links: boolean;
    } | null>(null);
    const [navigated, setNavigated] = useState(false);
    // Bumped by every reload: refetch the page and remount the frame.
    const [nonce, setNonce] = useState(0);
    const [frameKey, setFrameKey] = useState(() => newNonce());
    // Phone, but in a host that does not pin the pane (the task page's note overlay): the frame
    // is sized from where it starts to the bottom of the screen (MIP-2948), so the pane never
    // scrolls and the frame's own bottom is always on screen.
    const isPhone = useIsMobile();
    const measureTop = isPhone && !fillHeight;
    // The title is cut off with an ellipsis, so its tooltip has something to add. Measured when a
    // pointer arrives (a mouse, or the finger of a long press): the pane's width changes under it.
    const [titleClipped, setTitleClipped] = useState(false);
    const frameBoxRef = useRef<HTMLDivElement | null>(null);
    const [frameTop, setFrameTop] = useState<number | null>(null);
    // The frame whose page may be seen. Keyed by frame, so every new frame starts covered.
    const [revealedKey, setRevealedKey] = useState<string | null>(null);

    useLayoutEffect(() => {
        const box = frameBoxRef.current;
        if (!measureTop || !box) {
            setFrameTop(null);
            return;
        }
        const update = () => {
            // Where the frame starts with every scroller above it at the top.
            let scrolled = 0;
            for (let e = box.parentElement; e; e = e.parentElement) scrolled += e.scrollTop;
            setFrameTop(Math.max(0, Math.round(box.getBoundingClientRect().top + scrolled)));
        };
        update();
        window.addEventListener("resize", update);
        return () => window.removeEventListener("resize", update);
    }, [measureTop, phase, navigated, isActive, title]);

    const reload = useCallback(() => {
        setNavigated(false);
        setPhase("loading");
        setNonce((n) => n + 1);
    }, []);

    // Ask for the page's URL while this tab is the open one, once per Reload. The URL works for ONE
    // frame load (the API spends it), so leaving the tab, which removes the frame, also drops the URL:
    // coming back asks for a new one and shows the loading state meanwhile, never a frame that holds
    // a spent link. A request cut short by leaving the tab is not counted as done.
    const fetchedKeyRef = useRef<string | null>(null);
    useEffect(() => {
        if (!isActive) {
            fetchedKeyRef.current = null;
            setPhase((p) => (p === "ready" ? "loading" : p));
            return;
        }
        const key = `${noteType}:${noteId}:${nonce}`;
        if (fetchedKeyRef.current === key) return;
        setPhase("loading");
        const controller = new AbortController();
        let cancelled = false;
        loadHtmlNoteFrame(noteType, noteId, accessToken, controller.signal)
            .then((loaded) => {
                if (cancelled) return;
                fetchedKeyRef.current = key;
                setPage({
                    url: loaded.url,
                    nonce: loaded.nonce,
                    rev: loaded.rev,
                    links: loaded.links,
                });
                setFrameKey(newNonce());
                setPhase("ready");
            })
            .catch(() => {
                if (!cancelled) setPhase("error");
            });
        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [isActive, noteType, noteId, accessToken, nonce]);

    useEffect(() => onHtmlNoteReload(noteType, noteId, reload), [noteType, noteId, reload]);

    // A frame that comes back after the tab was left starts clean: counters and the verdict reset.
    const frameActive = isActive && phase === "ready" && !navigated;
    const frameNonce = page?.nonce;
    const pageLinks = page?.links === true;
    const urlLinkModal = useUrlLinkModal();

    const frameRef = useRef<HTMLIFrameElement | null>(null);
    const loadsRef = useRef(0);
    const confirmedRef = useRef(false);
    const graceTimerRef = useRef<number | null>(null);

    const clearGrace = useCallback(() => {
        if (graceTimerRef.current !== null) {
            window.clearTimeout(graceTimerRef.current);
            graceTimerRef.current = null;
        }
    }, []);

    // Each frame (a new key) starts its own count; leaving the tab or unmounting stops the timer.
    useEffect(() => {
        loadsRef.current = 0;
        confirmedRef.current = false;
        return clearGrace;
    }, [frameKey, frameActive, clearGrace]);

    useEffect(() => {
        if (!frameActive) return;
        // A frame that has fired `load` is left to its grace verdict below: showing it here could
        // put an unconfirmed page on screen just before the notice replaces it.
        const timer = window.setTimeout(() => {
            if (loadsRef.current === 0) setRevealedKey(frameKey);
        }, HTML_NOTE_REVEAL_TIMEOUT_MS);
        return () => window.clearTimeout(timer);
    }, [frameKey, frameActive]);

    // The sentinel's message. Only a message from THIS frame carrying the nonce the API gave us for
    // this URL counts (a look-alike page only has the URL, never the nonce).
    useEffect(() => {
        if (!frameActive || !frameNonce) return;
        const onMessage = (event: MessageEvent) => {
            if (event.source !== frameRef.current?.contentWindow) return;
            const data = event.data as Record<string, unknown> | null;
            if (data && typeof data === "object" && data[HTML_NOTE_LOADED_KEY] === frameNonce) {
                confirmedRef.current = true;
                setRevealedKey(frameKey);
                return;
            }
            // A shortcut pressed inside the page, replayed where the app listens (MIP-2762).
            if (!data || typeof data !== "object" || data.nonce !== frameNonce) return;
            // Somebody moves over the page: they are at the computer (MIP-4138).
            if (data[HTML_NOTE_HERE_KEY]) somebodyIsHere();
            const init = htmlNoteKeyInit(data[HTML_NOTE_KEY_KEY]);
            if (init) document.dispatchEvent(new KeyboardEvent("keydown", init));
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, [frameActive, frameKey, frameNonce]);

    // A link the member clicked in the page: a preview of the task, milestone or note, or the
    // project's page, or a web address in a new tab, exactly as a link in a note's text opens it.
    useEffect(() => {
        if (!frameActive || !frameNonce || !pageLinks) return;
        const onOpen = (event: MessageEvent) => {
            const source = frameRef.current?.contentWindow;
            if (!source || event.source !== source) return;
            const data = event.data as Record<string, unknown> | null;
            if (!data || typeof data !== "object" || data.nonce !== frameNonce) return;
            const target = htmlNoteOpenTarget(data[HTML_NOTE_OPEN_KEY]);
            if (!target) return;
            if (urlLinkModal) urlLinkModal.openModalByHref(target);
            else if (target.startsWith("/")) openAppUrl(target);
            else window.open(target, "_blank", "noopener,noreferrer");
        };
        window.addEventListener("message", onOpen);
        return () => window.removeEventListener("message", onOpen);
    }, [frameActive, frameNonce, pageLinks, urlLinkModal]);

    const handleFrameLoad = () => {
        loadsRef.current += 1;
        if (loadsRef.current > 1) {
            clearGrace();
            setNavigated(true);
            return;
        }
        // The first load: our own document must confirm it is the one that loaded.
        clearGrace();
        graceTimerRef.current = window.setTimeout(() => {
            graceTimerRef.current = null;
            if (!confirmedRef.current) setNavigated(true);
        }, HTML_NOTE_LOADED_GRACE_MS);
    };

    if (!isActive && !page) {
        // Never opened: nothing to show and nothing to fetch yet.
        return null;
    }

    if (phase === "error") {
        return (
            <NoteLoadState
                fillHeight={fillHeight}
                isActive={isActive}
                isLoading={false}
                error
                onRetry={reload}
            />
        );
    }

    // One tree, with one geometry, for "asking for the URL" and "the page is loading": the loader
    // below is the same element in both and does not move. The title rows hold their place unseen
    // until the page is on its way.
    const ready = phase === "ready";
    const revealed = revealedKey === frameKey;
    const loading = !ready || (frameActive && !revealed);

    return (
        <Box
            data-html-note={ready ? "" : undefined}
            sx={{
                display: isActive ? "flex" : "none",
                flexDirection: "column",
                width: "100%",
                minWidth: 0,
                paddingBottom: "8px",
                ...(fillHeight ? { flex: 1, minHeight: 0 } : {}),
            }}
        >
            {/* One line with an ellipsis everywhere (MIP-2948, MIP-3009), so a long title cannot
                take the page's height; the whole title is the tooltip (hover, or a long press).
                The inset is a margin, not padding, so the width measured is the text's own. */}
            <AppTooltip maxWidth={320} placement="bottom-start" title={titleClipped ? title : ""}>
                <Typography
                    data-html-note-title=""
                    level={isPhone ? "h3" : "h2"}
                    sx={{
                        visibility: ready ? "visible" : "hidden",
                        color: g.text.primary,
                        marginTop: { xs: "8px", md: "12px" },
                        marginX: TEXT_INSET,
                        minWidth: 0,
                        flexShrink: 0,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                    }}
                    onPointerEnter={(event) => {
                        const el = event.currentTarget;
                        setTitleClipped(el.scrollWidth > el.clientWidth);
                    }}
                >
                    {title}
                </Typography>
            </AppTooltip>
            <Box
                sx={{
                    visibility: ready ? "visible" : "hidden",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    marginBottom: "10px",
                    paddingX: TEXT_INSET,
                    color: g.text.secondary,
                }}
            >
                <WebRoundedIcon sx={{ fontSize: 16 }} aria-hidden />
                <Typography level="body-sm" sx={{ color: "inherit" }}>
                    {t.notes.htmlNote.label}
                </Typography>
            </Box>
            {navigated && ready ? (
                <EmptyState
                    body={t.notes.htmlNote.navigatedBody}
                    data-empty="html-note-navigated"
                    fill={fillHeight}
                    title={t.notes.htmlNote.navigatedTitle}
                    action={{
                        label: t.notes.htmlNote.reload,
                        onClick: reload,
                        icon: <ReplayRoundedIcon />,
                    }}
                />
            ) : (
                <Box
                    ref={frameBoxRef}
                    sx={{
                        position: "relative",
                        marginX: FRAME_INSET,
                        flex: fillHeight ? 1 : "none",
                        minHeight: fillHeight ? 0 : 420,
                        // `--app-vh` is the shell's height (the viewport less the notification
                        // banner); 180px leaves room for the header, tab strip, title and label.
                        height: fillHeight ? "auto" : "calc(var(--app-vh) - 180px)",
                        // A phone, in a pane that scrolls: from the frame's top to the bottom of
                        // the visible screen (`--app-vh` is `100dvh` less the status-bar strip and the banner, added back because the top is measured from the screen's edge).
                        ...(measureTop && frameTop !== null
                            ? {
                                  height: `calc(var(--app-vh) + var(--app-top-inset) + var(--app-banner-h, 0px) - ${frameTop}px - 16px - env(safe-area-inset-bottom, 0px))`,
                                  minHeight: 240,
                              }
                            : {}),
                        // The page scrolls inside the frame; a swipe that reaches its end stays there.
                        overscrollBehavior: "contain",
                        border: "1px solid",
                        borderColor: revealed && ready ? g.border.subtle : "transparent",
                        borderRadius: { xs: 0, md: g.radius.md },
                        // Width only: the `borderInline` shorthand would reset the left and right
                        // COLOUR to the text colour and leave the hairline on top and bottom only.
                        borderInlineWidth: { xs: 0, md: "1px" },
                        overflow: "hidden",
                        // A page with no background of its own is written for white. In the
                        // dark theme the app's surface stays behind the frame, loading or loaded.
                        backgroundColor: "white",
                        '[data-joy-color-scheme="dark"] &': { backgroundColor: "transparent" },
                    }}
                >
                    {/* Phone only: a soft shadow on the right edge says the page may run on past it
                        (swipe sideways inside the page). The page is never read, so it cannot say
                        whether it does; the shadow is faint and lets touches through. */}
                    {frameActive && revealed && (
                        <Box
                            data-html-note-edge=""
                            sx={{
                                display: { xs: "block", md: "none" },
                                position: "absolute",
                                inset: 0,
                                pointerEvents: "none",
                                zIndex: 1,
                                boxShadow: "inset -12px 0 10px -10px rgba(var(--g-ink-rgb), 0.22)",
                            }}
                            aria-hidden
                        />
                    )}
                    {loading && (
                        <Box
                            data-html-note-loading=""
                            sx={{
                                position: "absolute",
                                inset: 0,
                                // Over the see-through frame, so nobody taps a page they cannot see.
                                zIndex: 1,
                                display: "flex",
                                flexDirection: "column",
                            }}
                        >
                            <NoteLoadState
                                error={false}
                                isActive={isActive}
                                fillHeight
                                isLoading
                                onRetry={reload}
                            />
                        </Box>
                    )}
                    {frameActive && (
                        <iframe
                            key={frameKey}
                            ref={frameRef}
                            aria-hidden={revealed ? undefined : true}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            sandbox={HTML_NOTE_SANDBOX}
                            src={page?.url}
                            tabIndex={revealed ? undefined : -1}
                            title={fmt(t.notes.htmlNote.frameTitle, { title })}
                            style={{
                                display: "block",
                                width: "100%",
                                height: "100%",
                                border: 0,
                                colorScheme: theme,
                                opacity: revealed ? 1 : 0,
                            }}
                            onLoad={handleFrameLoad}
                        />
                    )}
                </Box>
            )}
        </Box>
    );
};
