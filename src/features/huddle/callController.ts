/**
 * What a call does: joins, keeps up with who is in it, mends a lost connection, and ends
 * (MIP-3532). Fetched with LiveKit when somebody opens a huddle; the app reaches it through
 * `huddle.ts`, and the screens read `callStore.ts`.
 */
import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { canBlur } from "./browserKind";
import {
    resetSignals,
    signalsArrived,
    signalsConnected,
    signalsGone,
    signalsLost,
    signalsReceived,
} from "./callSignals";
import { callState, patchCall, setCallState } from "./callStore";
import { fetchLiveHuddles, HuddleRefused, requestJoin, requestStay } from "./huddleApi";
import { createHuddleRoom, DeviceFailed, type CloseReason, type HuddleRoom } from "./huddleRoom";
import {
    huddleSession,
    isHuddleOver,
    liveHuddleIn,
    noteHuddle,
    noteILeft,
    refreshLiveHuddles,
    subscribeLiveHuddles,
} from "./liveHuddles";
import { sayPlanNeeded } from "./needsPlan";
import { huddlePrefs, saveHuddlePrefs, subscribeHuddlePrefs } from "./prefs";
import { RING_MS } from "./ringing";
import type { CallPerson, DeviceName, DeviceProblem, HuddlePerson, JoinAnswer } from "./types";

/** Alone this long: the call ends by itself. */
export const ALONE_ENDS_MS = 10 * 60_000;
/**
 * A break this short may have taken everybody out at once (the media server restarted), so the
 * huddle can look empty while all of them come back: join it whatever the list says. After that,
 * only the same huddle, so nobody ends up alone in a new one.
 */
const TRUST_BREAK_MS = 60_000;
const RETRY_MS = [0, 2_000, 4_000, 8_000, 15_000];
/** Then "Rejoin" is the person's to click, or the browser says it is online again. */
const GIVE_UP_MS = 5 * 60_000;
/** Timers stand still while a computer sleeps. Longer than a hidden tab's slowest timer (60 s). */
const SLEPT_MS = 90_000;

type Line = {
    room: HuddleRoom;
    /** Whose place is whose. */
    owners: Map<string, string>;
};

/** Microphone and camera as the person left them, so a reconnect brings them back. */
type Wants = { microphone: boolean; camera: boolean };

let line: Line | null = null;
let wanted: Wants = { microphone: true, camera: false };
/** Grows whenever the call here changes: what an older connection says is dropped. */
let turn = 0;
/** Grows with every click on a headset, and with "Leave". The running call does not depend on it. */
let clicks = 0;
let tries = 0;
/** Until when a break counts as short, and until when it is tried without a click. */
let trustUntil = 0;
let giveUpAt = 0;
/** The person asked for the call on this device, so it may be taken from another one. */
let wantedHere = false;
/** Slept too long to turn the microphone on again without a click. */
let clickOnly = false;
let beat = 0;
let clock: ReturnType<typeof setInterval> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let alone: ReturnType<typeof setTimeout> | undefined;
let askedWho = 0;
/** Muted, and talking for as long as a key is held. */
let holding = false;

const words = () => withHuddle(getMessages()).huddle;

const learn = (owners: Map<string, string>, people: readonly HuddlePerson[]) => {
    for (const person of people) owners.set(person.id, person.userId);
};

/** LiveKit says who is there; the server says which person each place belongs to. */
const showPeople = () => {
    const { call } = callState();
    if (!line || !call) return;
    const { owners, room } = line;
    const inRoom = room.people();
    const known = liveHuddleIn(call.channelId);
    if (known?.huddleId === call.huddleId) learn(owners, known.participants);
    if (inRoom.some((person) => !owners.has(person.id)) && Date.now() - askedWho > 3_000) {
        askedWho = Date.now();
        void refreshLiveHuddles();
    }
    const people: CallPerson[] = inRoom.map((person) => ({
        ...person,
        userId: person.isMe ? (huddleSession()?.userId ?? null) : (owners.get(person.id) ?? null),
    }));
    patchCall({ people });
    watchAlone(people.length < 2);
};

const watchAlone = (isAlone: boolean) => {
    const { call } = callState();
    if (!call || call.phase !== "connected") return;
    if (!isAlone) {
        clearTimeout(alone);
        // Somebody came: the ringing is over, also when they leave again.
        if (call.ringingUntil) patchCall({ ringingUntil: null });
        if (call.aloneSince !== null) patchCall({ aloneSince: null });
    } else if (call.aloneSince === null) countAlone();
};

/** The ten minutes as this tab counts them, from `since`. */
const countAlone = (since = Date.now()) => {
    clearTimeout(alone);
    patchCall({ aloneSince: since });
    alone = setTimeout(() => finish(words().over.alone), since + ALONE_ENDS_MS - Date.now());
};

/**
 * "Stay": the ten minutes start again, here and on the server, which ends the call by its own count
 * (MIP-3704). When the server did not take it, the time that was left comes back, and it is said.
 */
export const stayAlone = async (): Promise<void> => {
    const { call } = callState();
    if (!call || call.aloneSince === null) return;
    const before = call.aloneSince;
    const since = Date.now();
    countAlone(since);
    try {
        await requestStay(huddleSession()?.accessToken ?? null, call.huddleId);
    } catch {
        const now = callState().call;
        // Nothing to say when the call is over or elsewhere, or somebody came.
        if (now?.huddleId !== call.huddleId || now.phase === "moved") return;
        if (now.phase === "connected" && now.aloneSince === null) return;
        toast.error(words().messages.stayFailed, { id: "huddle" });
        // Only while it is still this count: a newer one is left to run.
        if (now.aloneSince === since) countAlone(before);
    }
};

const dropLine = () => {
    holding = false;
    signalsLost();
    clearTimeout(retry);
    clearTimeout(alone);
    line?.room.leave();
    line = null;
};

const watchSleep = () => {
    clearInterval(clock);
    beat = Date.now();
    clock = setInterval(noticeSleep, 1000);
};

/** After a sleep the call counts as lost since then. True when that was just found out. */
const noticeSleep = (): boolean => {
    const before = beat;
    beat = Date.now();
    const { call } = callState();
    if (!call || call.phase === "moved" || beat - before < SLEPT_MS) return false;
    clickOnly ||= beat - before > GIVE_UP_MS;
    dropLine();
    lose(before);
    return true;
};

/** The call is over here. `why` is said when the person did not end it themselves. */
const finish = (why?: string) => {
    const { call } = callState();
    turn += 1;
    dropLine();
    clearInterval(clock);
    resetSignals();
    setCallState({ call: null });
    if (call && call.phase !== "moved") noteILeft(call.channelId);
    if (why) toast.neutral(why, { id: "huddle" });
};

/** Over for everybody. A device that never got in says that its call did not connect. */
const finishOver = () => {
    const { over } = words();
    finish(callState().call?.joinedAt === null ? over.notConnected : over.ended);
};

const sayRefused = (channelId: string, refusal: HuddleRefused) => {
    const { refused } = words();
    if (refusal.code === "huddle_full") {
        // Said where they clicked, in place of "Join".
        const maxParticipants = refusal.maxParticipants ?? 25;
        setCallState({ full: { channelId, maxParticipants } });
        return;
    }
    // The others left while I chose my camera and microphone.
    if (refusal.code === "huddle_needs_plan") return void sayPlanNeeded();
    toast.error(refused[refusal.code], { id: "huddle" });
};

const onClosed = (reason: CloseReason) => {
    const { call } = callState();
    if (!call) return;
    if (reason === "removed") return finish(words().over.removed);
    if (reason === "ended") return finishOver();
    if (reason === "moved") return isElsewhere();
    if (noticeSleep()) return;
    dropLine();
    lose();
};

const isElsewhere = () => {
    turn += 1;
    dropLine();
    resetSignals();
    clearInterval(clock);
    patchCall({
        phase: "moved",
        people: [],
        window: "bar",
        problem: null,
        aloneSince: null,
        soundBlocked: false,
        backgroundStarting: false,
    });
};

/** When the break began. The first word of it sets how long it is trusted, and tried. */
const breakBegan = (since: number): number => {
    const began = callState().call?.brokenAt;
    if (began) return began;
    trustUntil = since + TRUST_BREAK_MS;
    giveUpAt = since + GIVE_UP_MS;
    return since;
};

/** The connection is gone: the only end that joins again by itself. */
const lose = (since = Date.now()) => {
    const { call } = callState();
    if (!call) return;
    turn += 1;
    patchCall({
        phase: "lost",
        brokenAt: breakBegan(since),
        // Their pictures stopped; the faces stay, so the line does not jump.
        people: call.people.map((p) => ({ ...p, camera: null, screen: null, speaking: false })),
        aloneSince: null,
        soundBlocked: false,
        backgroundStarting: false,
    });
    retryLater();
};

const retryLater = () => {
    const mine = turn;
    clearTimeout(retry);
    const retriesStopped = Date.now() > giveUpAt;
    patchCall({ retriesStopped });
    if (retriesStopped) return;
    const delay = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)];
    tries += 1;
    retry = setTimeout(() => void comeBack(mine), delay);
};

/** The huddle I was in: may I join it, is it over, or am I in it on another device by now? Throws
 *  when the server cannot be reached. */
const whereIsIt = async (): Promise<"here" | "over" | "elsewhere"> => {
    const { call } = callState();
    if (!call || isHuddleOver(call.huddleId)) return "over";
    const list = await fetchLiveHuddles(huddleSession()?.accessToken ?? null);
    if (list === "off") return "over";
    const isShort = Date.now() < trustUntil;
    const huddle = list.huddles.find(({ huddleId }) => huddleId === call.huddleId);
    if (!huddle) return isShort ? "here" : "over";
    // Early on, the place the server still shows as mine is the one that just broke.
    const me = huddleSession()?.userId;
    const isMeThere = huddle.participants.some((person) => person.userId === me);
    return isMeThere && !isShort && !wantedHere ? "elsewhere" : "here";
};

const comeBack = async (mine: number) => {
    const { call } = callState();
    if (mine !== turn || !call || noticeSleep()) return;
    try {
        const where = await whereIsIt();
        if (mine !== turn) return;
        if (where === "over") return finishOver();
        if (where === "elsewhere") return isElsewhere();
        const answer = await requestJoin(huddleSession()?.accessToken ?? null, call.channelId);
        if (mine !== turn) return;
        await open(answer, wanted);
    } catch (error) {
        if (mine !== turn) return;
        const code = error instanceof HuddleRefused ? error.code : "unreachable";
        // `huddle_needs_plan`: a break took everybody out, and only a paid plan may be the first
        // one back. Somebody else's retry opens the call, so mine is tried again.
        const mends = [
            "unreachable",
            "huddles_unavailable",
            "too_many_tries",
            "failed",
            "huddle_needs_plan",
        ];
        if (!mends.includes(code)) {
            finish();
            sayRefused(call.channelId, error as HuddleRefused);
            return;
        }
        patchCall({ phase: "lost" });
        retryLater();
    }
};

/** Connects to the huddle the server let me in to. */
const open = async (answer: JoinAnswer, wants: Wants) => {
    dropLine();
    const mine = ++turn;
    wanted = { ...wants };
    watchSleep();
    noteHuddle(answer.huddle);
    const room = createHuddleRoom({
        onPeople: () => mine === turn && showPeople(),
        onReconnecting: () => {
            if (mine !== turn || noticeSleep()) return;
            clearTimeout(alone);
            const brokenAt = breakBegan(Date.now());
            // `aloneSince` stays: the server counts on through a break that is mended.
            patchCall({ phase: "reconnecting", brokenAt });
        },
        onReconnected: () => {
            if (mine !== turn) return;
            patchCall({ phase: "connected", brokenAt: null });
            signalsConnected(room);
            showPeople();
            const since = callState().call?.aloneSince;
            if (since) countAlone(since);
        },
        onClosed: (reason) => mine === turn && onClosed(reason),
        onSoundBlocked: (soundBlocked) => mine === turn && patchCall({ soundBlocked }),
        onMessage: (from, data) => mine === turn && signalsReceived(from, data),
        onArrived: (id) => mine === turn && signalsArrived(id),
        onGone: (id) => mine === turn && signalsGone(id),
    });
    line = { room, owners: new Map() };
    learn(line.owners, answer.huddle.participants);
    line.owners.set(answer.participantId, huddleSession()?.userId ?? "");
    patchCall({ huddleId: answer.huddle.huddleId });

    try {
        await room.connect(answer.url, answer.token);
    } catch (error) {
        console.warn("[huddle] could not connect", error);
        if (mine === turn && line) {
            dropLine();
            lose();
        }
        return;
    }
    if (mine !== turn) return;
    tries = 0;
    wantedHere = false;
    const joinedAt = callState().call?.joinedAt ?? Date.now();
    patchCall({ phase: "connected", joinedAt, brokenAt: null });
    signalsConnected(room);
    showPeople();
    if (wants.microphone) await setDevice("microphone", true);
    // Asked again: it may have been turned off while the microphone started.
    if (wanted.camera && mine === turn) await setDevice("camera", true);
};

/**
 * A click on a headset. Starting a huddle opens the window with camera and microphone first, and
 * `enter` follows from its button. Joining one that runs does the same, unless switched off in
 * Settings: then in at once, with the microphone and camera as this computer's settings say.
 */
export const join = async (channelId: string, chatName: string): Promise<void> => {
    const { checkOnJoin, joinMicrophone, joinCamera } = huddlePrefs();
    if (checkOnJoin || !liveHuddleIn(channelId)?.participants.length) {
        // A join still on its way gives way to this one.
        clicks += 1;
        setCallState({ joining: null, full: null, preview: { channelId, chatName } });
        return;
    }
    const wants = { microphone: joinMicrophone, camera: joinCamera };
    await enter(channelId, chatName, wants, { onlyJoin: true });
};

/** Into the chat's huddle. A call in another chat ends when this one starts. */
export const enter = async (
    channelId: string,
    chatName: string,
    wants: Wants,
    { onlyJoin = false } = {}
): Promise<void> => {
    const mine = ++clicks;
    setCallState({ joining: channelId, full: null, preview: null });
    const { accessToken } = huddleSession() ?? { accessToken: null };
    try {
        const answer = await requestJoin(accessToken, channelId).catch((error: HuddleRefused) => {
            // It ended between the click and the answer: asked again, a new one starts, unless
            // the click was only to join.
            if (error.code === "huddle_ended" && !onlyJoin) {
                return requestJoin(accessToken, channelId);
            }
            throw error;
        });
        if (mine !== clicks) return;
        const { call } = callState();
        if (call && call.channelId !== channelId) finish();
        tries = 0;
        clickOnly = false;
        // Nobody is in it, so I am calling: in a direct message the other one rings.
        const rings = answer.huddle.channelKind === 1 && answer.huddle.participants.length === 0;
        setCallState({
            joining: null,
            call: {
                channelId,
                chatName,
                huddleId: answer.huddle.huddleId,
                phase: "connecting",
                joinedAt: null,
                brokenAt: null,
                retriesStopped: false,
                aloneSince: null,
                people: [],
                problem: null,
                soundBlocked: false,
                window: "call",
                ringingUntil: rings ? Date.now() + RING_MS : null,
            },
        });
        await open(answer, wants);
    } catch (error) {
        if (mine !== clicks) return;
        setCallState({ joining: null });
        if (error instanceof HuddleRefused && error.code === "huddle_ended" && onlyJoin) {
            toast.neutral(words().over.ended, { id: "huddle" });
        } else {
            sayRefused(
                channelId,
                error instanceof HuddleRefused ? error : new HuddleRefused("failed")
            );
        }
        void refreshLiveHuddles();
    }
};

/** Out of the call, and of the one that was just asked for. */
export const leave = () => {
    clicks += 1;
    if (callState().joining) setCallState({ joining: null });
    finish();
};

const tryAgain = () => {
    const { call } = callState();
    if (!call) return;
    dropLine();
    turn += 1;
    tries = 1;
    giveUpAt = Date.now() + GIVE_UP_MS;
    watchSleep();
    if (call.phase === "moved") {
        trustUntil = 0;
        // "Move it here" is a way in, like "Join".
        patchCall({ phase: "connecting", brokenAt: Date.now(), window: "call" });
    } else patchCall({ phase: "lost", retriesStopped: false });
    void comeBack(turn);
};

/** "Rejoin", and "Move it here": the same huddle, never a new one in its place. */
export const rejoin = () => {
    wantedHere = true;
    clickOnly = false;
    tryAgain();
};

const setDevice = async (device: DeviceName, on: boolean): Promise<DeviceProblem | null> => {
    const mine = turn;
    const used = line;
    if (!used) return null;
    if (device !== "screen") wanted[device] = on;
    if (device === "camera" && on && huddlePrefs().background !== "none" && canBlur())
        patchCall({ backgroundStarting: true });
    const set = {
        microphone: used.room.setMicrophone,
        camera: used.room.setCamera,
        screen: used.room.setScreen,
    }[device];
    let problem: DeviceProblem | null = null;
    try {
        await set(on);
    } catch (error) {
        const trouble = error instanceof DeviceFailed ? error.trouble : "other";
        // Closing the browser's "choose a screen" window is an answer, not a problem.
        if (device === "screen" && trouble === "blocked") return null;
        problem = trouble === "background" ? { device: "camera", trouble } : { device, trouble };
    }
    if (mine !== turn) return null;
    if (device === "camera") patchCall({ backgroundStarting: false });
    if (problem && device !== "screen") wanted[device] = false;
    const shown = callState().call?.problem;
    if (problem || shown?.device === device) patchCall({ problem });
    return problem;
};

/** Turns it on or off. Answers the problem, if there was one. */
export const toggleDevice = (device: DeviceName): Promise<DeviceProblem | null> => {
    // A click on the microphone decides, whatever a held key says later.
    if (device === "microphone") holding = false;
    const me = callState().call?.people.find((person) => person.isMe);
    if (!me) return Promise.resolve(null);
    const isOn = { microphone: me.micOn, camera: me.camera, screen: me.screen }[device];
    return setDevice(device, !isOn);
};

export const startSound = () => line?.room.startSound();

/**
 * Hold to talk (MIP-3963). `wanted` is left alone, so a call that joins again is muted. False when
 * there is nothing to talk into: not in, or the microphone is on already.
 */
export const startTalking = (): boolean => {
    const { call } = callState();
    const me = call?.people.find((person) => person.isMe);
    if (holding || !line || call?.phase !== "connected" || !me || me.micOn) return false;
    holding = true;
    const mine = turn;
    void line.room.talk(true).catch((error) => {
        if (mine !== turn) return;
        holding = false;
        const trouble = error instanceof DeviceFailed ? error.trouble : "other";
        patchCall({
            problem: {
                device: "microphone",
                trouble: trouble === "background" ? "other" : trouble,
            },
        });
    });
    return true;
};

export const stopTalking = (): void => {
    if (!holding) return;
    holding = false;
    void line?.room.talk(false).catch((error) => console.warn("[huddle] could not mute", error));
};

/** My open microphone, for the hint only; null before it was ever on. */
export const microphoneTrack = (): MediaStreamTrack | null => line?.room.microphoneTrack() ?? null;

const PREF = { audioinput: "microphone", videoinput: "camera", audiooutput: "speaker" } as const;

/** Changes the device of the running call, and keeps the choice as Settings does (MIP-3962). */
export const chooseDevice = async (kind: MediaDeviceKind, deviceId: string): Promise<void> => {
    const mine = turn;
    const device = PREF[kind];
    try {
        // Between two connections there is nothing to switch: the next one reads the choice.
        await line?.room.switchDevice(kind, deviceId);
    } catch (error) {
        if (mine !== turn) return;
        const trouble = error instanceof DeviceFailed ? error.trouble : "other";
        if (device === "speaker") toast.error(words().live.speakerFailed, { id: "huddle" });
        else if (trouble !== "background") patchCall({ problem: { device, trouble } });
        else patchCall({ problem: { device: "camera", trouble } });
        return;
    }
    saveHuddlePrefs({ [device]: deviceId });
};

/** The background was changed, here, in Settings or in another tab, while a call runs. */
let backgroundWanted = huddlePrefs().background;
const onBackgroundChanged = async () => {
    const { background } = huddlePrefs();
    if (background === backgroundWanted) return;
    backgroundWanted = background;
    const used = line;
    if (!used || !canBlur()) return;
    const mine = turn;
    // What was said about one that did not start has nothing left to say.
    if (callState().call?.problem?.trouble === "background") patchCall({ problem: null });
    if (background !== "none") patchCall({ backgroundStarting: true });
    try {
        await used.room.matchBackground();
        if (mine === turn) patchCall({ backgroundStarting: false });
    } catch (error) {
        if (mine !== turn) return;
        const trouble = error instanceof DeviceFailed ? error.trouble : "other";
        wanted.camera = false;
        patchCall({ backgroundStarting: false, problem: { device: "camera", trouble } });
    }
};
subscribeHuddlePrefs(() => void onBackgroundChanged());

// A place whose person we did not know is named by the list we asked for.
subscribeLiveHuddles(() => {
    if (line && callState().call?.people.some((person) => person.userId === null)) showPeople();
});
window.addEventListener("online", () => {
    if (noticeSleep()) return;
    if (callState().call?.phase === "lost" && !clickOnly) tryAgain();
});
