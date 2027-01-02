import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, Pause, Play, Volume2, X } from "lucide-react";

import { prefersReducedMotion } from "../../utils/motion";
import type { Lang } from "../lpLang";
import { CLIP_SIZE, clipBase, CLIPS, type ClipName, type Film } from "./clips";
import { holdTurns, joinTurns, wantTurn } from "./clipTurns";

const LABELS = {
    en: {
        play: "Play",
        pause: "Pause",
        enlarge: "Enlarge",
        close: "Close",
        film: "Full film",
        sound: "With music",
    },
    ja: {
        play: "再生",
        pause: "一時停止",
        enlarge: "拡大",
        close: "閉じる",
        film: "全編を見る",
        sound: "音楽つき",
    },
} satisfies Record<Lang, Record<string, string>>;

/** A clip starts by itself unless the visitor asked for less motion or less data. */
const startsAlone = (): boolean => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    return !prefersReducedMotion() && connection?.saveData !== true;
};

/** How close to the window a still is before it loads. */
const NEAR = "300px";

/**
 * The still. The browser's own `loading="lazy"` fetches a picture up to 2500 px away, which would
 * put the first clips of the home page into its first load, so this waits until it is near.
 */
function Still({
    name,
    lang,
    sizes,
    priority = false,
    onShown,
}: {
    name: ClipName;
    lang: Lang;
    sizes: string;
    priority?: boolean;
    /** The picture is there (or will not come). */
    onShown?: () => void;
}) {
    const ref = useRef<HTMLImageElement>(null);
    const [near, setNear] = useState(priority);
    useEffect(() => {
        if (near || !ref.current) return;
        const observer = new IntersectionObserver(
            (changes) => {
                if (changes.some((change) => change.isIntersecting)) setNear(true);
            },
            { rootMargin: NEAR }
        );
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [near]);
    const base = clipBase(name);
    return (
        <img
            ref={ref}
            alt={CLIPS[name][lang]}
            className="lp-clip__still"
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            height={CLIP_SIZE.height}
            sizes={sizes}
            src={near ? `${base}.webp` : undefined}
            srcSet={near ? `${base}.webp 800w, ${base}@2x.webp 1600w` : undefined}
            width={CLIP_SIZE.width}
            onError={onShown}
            onLoad={onShown}
        />
    );
}

/** A large window over the page. While it is open, no clip on the page plays. */
function LargeView({
    title,
    lang,
    className = "",
    onClose,
    children,
}: {
    title: string;
    lang: Lang;
    className?: string;
    onClose: () => void;
    children: ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    // `showModal` keeps the focus inside, closes on Escape and gives the focus back on close.
    useEffect(() => {
        ref.current?.showModal?.();
        return holdTurns();
    }, []);
    // The browser gives the focus back only when it closes the dialog itself, so every way out goes
    // through `close()`, and the `close` event takes the dialog off the page.
    const close = () => {
        if (ref.current?.open) ref.current.close();
        else onClose();
    };
    return (
        // A click beside the picture closes it; the keyboard has Escape and the Close button.
        <dialog
            ref={ref}
            aria-label={title}
            className={`lp-clip-dialog ${className}`.trim()}
            onClose={onClose}
            onClick={(event) => {
                if (event.target === event.currentTarget) close();
            }}
        >
            <div className="lp-clip-dialog__box">
                <div className="lp-clip-dialog__head">
                    <p>{title}</p>
                    <button
                        aria-label={LABELS[lang].close}
                        className="lp-btn lp-btn--secondary lp-icon-btn"
                        type="button"
                        onClick={close}
                    >
                        <X size={18} aria-hidden />
                    </button>
                </div>
                {children}
            </div>
        </dialog>
    );
}

/** The clip in a large window, with the browser's own player controls (full screen, speed, seek). */
function ClipDialog({ name, lang, onClose }: { name: ClipName; lang: Lang; onClose: () => void }) {
    const base = clipBase(name);
    return (
        <LargeView lang={lang} title={CLIPS[name][lang]} onClose={onClose}>
            <video
                autoPlay={!prefersReducedMotion()}
                height={CLIP_SIZE.height}
                poster={`${base}@2x.webp`}
                src={`${base}.mp4`}
                width={CLIP_SIZE.width}
                controls
                loop
                muted
                playsInline
            />
        </LargeView>
    );
}

/** The whole film, with its sound and the music's credit. The visitor asked, so it starts. */
function FilmDialog({ film, lang, onClose }: { film: Film; lang: Lang; onClose: () => void }) {
    const { music } = film;
    return (
        <LargeView
            className="lp-clip-dialog--film"
            lang={lang}
            title={film.title[lang]}
            onClose={onClose}
        >
            <video
                height={CLIP_SIZE.height}
                poster={film.poster}
                src={film.src}
                width={CLIP_SIZE.width}
                autoPlay
                controls
                playsInline
            />
            <p className="lp-clip-dialog__credit" lang="en" translate="no">
                Music: &quot;{music.work}&quot; {music.by} (
                <a href={music.siteUrl} rel="noreferrer" target="_blank">
                    {music.site}
                </a>
                ),{" "}
                <a href={music.licenceUrl} rel="noreferrer" target="_blank">
                    {music.licence}
                </a>
            </p>
        </LargeView>
    );
}

/**
 * A short clip that plays while the visitor looks at it: muted, in a loop, one at a time on a page
 * (`clipTurns`). Until its first turn only the still is there, so a clip further down the page
 * costs one small picture. It does not start by itself for a visitor who asked for less motion or
 * less data; the play button does.
 */
export function Clip({
    name,
    lang,
    caption,
    priority = false,
    sizes = "(max-width: 980px) 100vw, 700px",
    film,
    toolsBelow = false,
}: {
    name: ClipName;
    lang: Lang;
    caption?: string;
    /** Above the fold: load the still first instead of lazily. */
    priority?: boolean;
    /** How wide the clip is drawn, for the browser's choice of still. */
    sizes?: string;
    /** The clip is the start of this film: a button under it (or a click on it) plays the film. */
    film?: Film;
    /** The clip has a label of its own at the top right: the button stands beside its caption. */
    toolsBelow?: boolean;
}) {
    const frame = useRef<HTMLDivElement>(null);
    const video = useRef<HTMLVideoElement>(null);
    const [wants, setWants] = useState(startsAlone);
    const [turn, setTurn] = useState(false);
    /** Had a turn: the film is loaded, and stays where it stopped. */
    const [loaded, setLoaded] = useState(false);
    /** The film has a picture to show in place of the still. */
    const [started, setStarted] = useState(false);
    const [large, setLarge] = useState(false);
    /** The still is in: only now may the film load, so it never slows the picture down. */
    const [ready, setReady] = useState(false);
    const t = LABELS[lang];

    useEffect(() => {
        const el = frame.current;
        if (!el || !ready) return;
        return joinTurns(el, (mine) => {
            setTurn(mine);
            if (mine) setLoaded(true);
        });
    }, [ready]);

    useEffect(() => {
        if (frame.current) wantTurn(frame.current, wants);
    }, [wants, ready]);

    useEffect(() => {
        const el = video.current;
        if (!el) return;
        if (!turn) {
            el.pause();
            return;
        }
        // Refused (a phone in low-power mode) or not loaded: back to the still and its play button,
        // and the turn goes to the next clip. A pause that cuts a starting film short rejects too
        // (AbortError), and that is neither.
        el.play()?.catch((error: unknown) => {
            if ((error as DOMException)?.name !== "AbortError") setWants(false);
        });
    }, [turn, loaded]);

    // A clip that waits while another one plays shows the play button, and takes the turn.
    const playing = wants && turn;
    const toggle = () => {
        setWants(!playing);
        if (frame.current) wantTurn(frame.current, !playing, true);
    };

    return (
        <figure className="lp-clip-wrap">
            <div ref={frame} className="lp-shot lp-clip">
                <Still
                    lang={lang}
                    name={name}
                    priority={priority}
                    sizes={sizes}
                    onShown={() => setReady(true)}
                />
                {loaded && (
                    <video
                        ref={video}
                        className="lp-clip__film"
                        data-started={started ? "" : undefined}
                        src={`${clipBase(name)}.mp4`}
                        tabIndex={-1}
                        aria-hidden
                        loop
                        muted
                        playsInline
                        onError={() => setWants(false)}
                        onPlaying={() => setStarted(true)}
                    />
                )}
                {/* The whole picture opens the film, for a pointer. The keyboard and screen readers
                    use the named button under it. */}
                {film && (
                    <button
                        className="lp-clip__open"
                        tabIndex={-1}
                        type="button"
                        aria-hidden
                        onClick={() => setLarge(true)}
                    />
                )}
                <div className="lp-clip__tools" data-below={toolsBelow ? "" : undefined}>
                    <button
                        aria-label={`${playing ? t.pause : t.play}: ${CLIPS[name][lang]}`}
                        title={playing ? t.pause : t.play}
                        type="button"
                        onClick={toggle}
                    >
                        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                    </button>
                    {!film && (
                        <button
                            aria-label={`${t.enlarge}: ${CLIPS[name][lang]}`}
                            title={t.enlarge}
                            type="button"
                            onClick={() => setLarge(true)}
                        >
                            <Maximize2 aria-hidden />
                        </button>
                    )}
                </div>
            </div>
            {caption && <figcaption className="lp-caption">{caption}</figcaption>}
            {film && (
                // Two films on one page: the name says which.
                <button
                    aria-label={`${t.film} ${film.length}: ${film.title[lang]}`}
                    className="lp-film-btn"
                    title={t.sound}
                    type="button"
                    onClick={() => setLarge(true)}
                >
                    <span className="lp-film-btn__icon" aria-hidden>
                        <Play />
                    </span>
                    {t.film}
                    <span className="lp-film-btn__length lp-num">
                        <Volume2 aria-hidden />
                        {film.length}
                    </span>
                </button>
            )}
            {large &&
                (film ? (
                    <FilmDialog film={film} lang={lang} onClose={() => setLarge(false)} />
                ) : (
                    <ClipDialog lang={lang} name={name} onClose={() => setLarge(false)} />
                ))}
        </figure>
    );
}

/** For a place too narrow to read a clip in: its still, which opens the clip large. */
export function ClipStill({ name, lang, badge }: { name: ClipName; lang: Lang; badge?: string }) {
    const [large, setLarge] = useState(false);
    return (
        <>
            <button
                aria-label={`${LABELS[lang].play}: ${CLIPS[name][lang]}${badge ? ` (${badge})` : ""}`}
                className="lp-shot lp-clip lp-clip--still"
                type="button"
                onClick={() => setLarge(true)}
            >
                <Still lang={lang} name={name} sizes="(max-width: 720px) 100vw, 380px" />
                <span className="lp-clip__play" aria-hidden>
                    <Play />
                </span>
                {badge && <span className="lp-badge lp-clip__badge">{badge}</span>}
            </button>
            {large && <ClipDialog lang={lang} name={name} onClose={() => setLarge(false)} />}
        </>
    );
}
