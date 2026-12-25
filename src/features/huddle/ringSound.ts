/**
 * The ring of a direct-message huddle (MIP-3895): our own two soft notes, made in the browser, so
 * there is no sound file to load. One Genos tab of a browser plays it, and none while a tab of it
 * is in a call.
 */
import { IN_CALL_LOCK } from "./ringing";

const EVERY_SECONDS = 3;
/** Hz, and when in each ring it starts. A rising fourth, then the upper note again. */
const NOTES: readonly (readonly [number, number])[] = [
    [587.33, 0],
    [783.99, 0.18],
    [783.99, 0.48],
];
const NOTE_SECONDS = 0.7;
const LOUDNESS = 0.14;
const LOCK = "genos-huddle-ring";

const note = (context: AudioContext, out: AudioNode, hertz: number, at: number) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(LOUDNESS, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_SECONDS);
    gain.connect(out);
    // A quiet octave above gives the note its edge, so it is heard over other sound.
    for (const [frequency, level] of [
        [hertz, 1],
        [hertz * 2, 0.25],
    ]) {
        const tone = context.createOscillator();
        const share = context.createGain();
        tone.frequency.value = frequency;
        share.gain.value = level;
        tone.connect(share).connect(gain);
        tone.start(at);
        tone.stop(at + NOTE_SECONDS + 0.05);
    }
};

/** The last ring's hold on the lock: the next one asks once it is given back. */
let turn: Promise<unknown> = Promise.resolve();

/** A browser plays no sound for a page nobody has clicked in: another tab may be allowed to. */
const maySound = () =>
    typeof AudioContext !== "undefined" &&
    (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
        ?.hasBeenActive !== false;

/** Rings for `ms` at most. Returns what stops it. */
export const startRinging = (ms: number): (() => void) => {
    if (!maySound() || ms <= 0) return () => {};
    let stopped = false;
    let release = () => {};
    const play = () => {
        if (stopped) return;
        let context: AudioContext;
        try {
            context = new AudioContext();
        } catch {
            return;
        }
        // All of it is planned now: a hidden tab's timers are too slow to keep time.
        const from = context.currentTime + 0.05;
        for (let ring = 0; ring * EVERY_SECONDS < ms / 1000; ring += 1) {
            for (const [hertz, at] of NOTES) {
                note(context, context.destination, hertz, from + ring * EVERY_SECONDS + at);
            }
        }
        void context.resume?.().catch(() => {});
        const end = setTimeout(() => stop(), ms);
        const before = release;
        release = () => {
            clearTimeout(end);
            void context.close().catch(() => {});
            before();
        };
    };
    const stop = () => {
        stopped = true;
        release();
        release = () => {};
    };

    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks) play();
    else {
        // Held while ringing. Another tab has it: it rings, this one stays quiet.
        const ask = () =>
            locks.request(LOCK, { ifAvailable: true }, async (lock) => {
                if (!lock) return;
                const { held } = await locks.query();
                if (stopped || held?.some((other) => other.name === IN_CALL_LOCK)) return;
                await new Promise<void>((done) => {
                    release = done;
                    play();
                });
            });
        turn = turn.then(() => (stopped ? undefined : ask())).catch(() => {});
    }
    return stop;
};
