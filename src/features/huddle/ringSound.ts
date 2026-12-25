/**
 * The ring of a direct-message huddle (MIP-3895): our own two soft notes, made in the browser, so
 * there is no sound file to load. One Genos tab of a browser plays it, and none while a tab of it
 * is in a call.
 */
import { huddlePrefs, type RingSound } from "./prefs";
import { IN_CALL_LOCK } from "./ringing";

const EVERY_SECONDS = 3;

/** One ring: the notes (Hz, and when in the ring each starts) and how long each sounds. */
type Ring = { notes: readonly (readonly [number, number])[]; seconds: number };

const RINGS: Record<RingSound, Ring> = {
    // A rising fourth, then the upper note again.
    chime: {
        notes: [
            [587.33, 0],
            [783.99, 0.18],
            [783.99, 0.48],
        ],
        seconds: 0.7,
    },
    // Two long notes going down.
    bell: {
        notes: [
            [1046.5, 0],
            [783.99, 0.45],
        ],
        seconds: 1.3,
    },
    // Three short, low knocks.
    pulse: {
        notes: [
            [440, 0],
            [440, 0.22],
            [440, 0.44],
        ],
        seconds: 0.18,
    },
};
const LOUDNESS = 0.14;
const LOCK = "genos-huddle-ring";

const note = (
    context: AudioContext,
    out: AudioNode,
    hertz: number,
    at: number,
    seconds: number
) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(LOUDNESS, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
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
        tone.stop(at + seconds + 0.05);
    }
};

/** The last ring's hold on the lock: the next one asks once it is given back. */
let turn: Promise<unknown> = Promise.resolve();

/** One ring of `sound`, starting at `from`. */
const ringOnce = (context: AudioContext, out: AudioNode, sound: RingSound, from: number) => {
    const { notes, seconds } = RINGS[sound];
    for (const [hertz, at] of notes) note(context, out, hertz, from + at, seconds);
};

/** How long a ring of `playRing` takes, and its context lives. */
export const ONE_RING_MS = 1800;

/**
 * One ring now, for Settings: to hear a ring sound, or a speaker. With `speaker`, it goes to that
 * device, where the browser can do that.
 */
export const playRing = async (sound: RingSound, speaker = ""): Promise<void> => {
    if (typeof AudioContext === "undefined") return;
    const context = new AudioContext();
    let out: AudioNode = context.destination;
    let element: (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null = null;
    if (speaker && "setSinkId" in HTMLMediaElement.prototype) {
        const stream = context.createMediaStreamDestination();
        element = new Audio();
        element.srcObject = stream.stream;
        out = stream;
        // A speaker that is gone: the sound goes to the computer's default.
        await element.setSinkId?.(speaker).catch(() => {});
    }
    ringOnce(context, out, sound, context.currentTime + 0.05);
    await element?.play().catch(() => {});
    await context.resume?.().catch(() => {});
    await new Promise((done) => setTimeout(done, ONE_RING_MS));
    element?.pause();
    await context.close().catch(() => {});
};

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
        const sound = huddlePrefs().ringSound;
        for (let ring = 0; ring * EVERY_SECONDS < ms / 1000; ring += 1) {
            ringOnce(context, context.destination, sound, from + ring * EVERY_SECONDS);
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
