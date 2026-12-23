/**
 * What a call does: joins, keeps up with who is in it, mends a lost connection, and ends
 * (MIP-3532). Fetched with LiveKit when somebody opens a huddle; the app reaches it through
 * `huddle.ts`, and the screens read `callStore.ts`.
 */
import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { callState, patchCall, setCallState } from "./callStore";
import { fetchLiveHuddles, HuddleRefused, requestJoin } from "./huddleApi";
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

type Line = {
    room: HuddleRoom;
    /** Whose place is whose. */
    owners: Map<string, string>;
};

/** Microphone and camera as the person left them, so a reconnect brings them back. */
type Wants = { microphone: boolean; camera: boolean };

let line: Line | null = null;
let wanted: Wants = { microphone: true, camera: false };
/** Grows with every join and every end: an answer for an older one is dropped. */
let turn = 0;
let tries = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let alone: ReturnType<typeof setTimeout> | undefined;
let askedWho = 0;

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
        if (call.aloneSince !== null) patchCall({ aloneSince: null });
    } else if (call.aloneSince === null) stayAlone();
};

/** The ten minutes start (again). */
export const stayAlone = () => {
    clearTimeout(alone);
    patchCall({ aloneSince: Date.now() });
    alone = setTimeout(() => finish(words().over.alone), ALONE_ENDS_MS);
};

const dropLine = () => {
    clearTimeout(retry);
    clearTimeout(alone);
    line?.room.leave();
    line = null;
};

/** The call is over here. `why` is said when the person did not end it themselves. */
const finish = (why?: string) => {
    const { call } = callState();
    turn += 1;
    dropLine();
    setCallState({ call: null });
    if (call && call.phase !== "moved") noteILeft(call.channelId);
    if (why) toast.neutral(why, { id: "huddle" });
};

const sayRefused = (channelId: string, refusal: HuddleRefused) => {
    const { refused } = words();
    if (refusal.code === "huddle_full") {
        // Said where they clicked, in place of "Join".
        const maxParticipants = refusal.maxParticipants ?? 25;
        setCallState({ full: { channelId, maxParticipants } });
        return;
    }
    toast.error(refused[refusal.code], { id: "huddle" });
};

const onClosed = (reason: CloseReason) => {
    const { call } = callState();
    if (!call) return;
    if (reason === "removed") return finish(words().over.removed);
    if (reason === "ended") return finish(words().over.ended);
    dropLine();
    if (reason === "moved") {
        turn += 1;
        patchCall({
            phase: "moved",
            people: [],
            fullView: false,
            problem: null,
            aloneSince: null,
        });
        return;
    }
    lose();
};

/** The connection is gone: the only end that joins again by itself. */
const lose = () => {
    const { call } = callState();
    if (!call) return;
    tries = 0;
    patchCall({
        phase: "lost",
        brokenAt: call.brokenAt ?? Date.now(),
        // Their pictures stopped; the faces stay, so the line does not jump.
        people: call.people.map((p) => ({ ...p, camera: null, screen: null, speaking: false })),
        aloneSince: null,
        soundBlocked: false,
    });
    retryLater();
};

const retryLater = () => {
    const mine = turn;
    clearTimeout(retry);
    const delay = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)];
    tries += 1;
    retry = setTimeout(() => void comeBack(mine), delay);
};

/** Is the huddle I was in still worth joining? Throws when the server cannot be reached. */
const stillThere = async (): Promise<boolean> => {
    const { call } = callState();
    if (!call || isHuddleOver(call.huddleId)) return false;
    const list = await fetchLiveHuddles(huddleSession()?.accessToken ?? null);
    if (list === "off") return false;
    if (list.some((huddle) => huddle.huddleId === call.huddleId)) return true;
    return call.brokenAt !== null && Date.now() - call.brokenAt < TRUST_BREAK_MS;
};

const comeBack = async (mine: number) => {
    const { call } = callState();
    if (mine !== turn || !call) return;
    try {
        if (!(await stillThere())) {
            if (mine === turn) finish(words().over.ended);
            return;
        }
        const answer = await requestJoin(huddleSession()?.accessToken ?? null, call.channelId);
        if (mine !== turn) return;
        await open(answer, wanted);
    } catch (error) {
        if (mine !== turn) return;
        const code = error instanceof HuddleRefused ? error.code : "unreachable";
        const mends = ["unreachable", "huddles_unavailable", "too_many_tries", "failed"];
        if (!mends.includes(code)) {
            finish();
            sayRefused(call.channelId, error as HuddleRefused);
            return;
        }
        const broken = callState().call?.brokenAt;
        if (broken && Date.now() - broken > GIVE_UP_MS) return;
        retryLater();
    }
};

/** Connects to the huddle the server let me in to. */
const open = async (answer: JoinAnswer, wants: Wants) => {
    dropLine();
    const mine = ++turn;
    wanted = { ...wants };
    noteHuddle(answer.huddle);
    const room = createHuddleRoom({
        onPeople: () => mine === turn && showPeople(),
        onReconnecting: () => {
            if (mine !== turn) return;
            clearTimeout(alone);
            const brokenAt = callState().call?.brokenAt ?? Date.now();
            patchCall({ phase: "reconnecting", brokenAt, aloneSince: null });
        },
        onReconnected: () => {
            if (mine !== turn) return;
            patchCall({ phase: "connected", brokenAt: null });
            showPeople();
        },
        onClosed: (reason) => mine === turn && onClosed(reason),
        onSoundBlocked: (soundBlocked) => mine === turn && patchCall({ soundBlocked }),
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
    const joinedAt = callState().call?.joinedAt ?? Date.now();
    patchCall({ phase: "connected", joinedAt, brokenAt: null });
    showPeople();
    if (wants.microphone) await setDevice("microphone", true);
    if (wants.camera && mine === turn) await setDevice("camera", true);
};

/** One click: in, microphone on, camera off. A call in another chat ends when this one starts. */
export const join = async (channelId: string, chatName: string): Promise<void> => {
    const mine = ++turn;
    setCallState({ joining: channelId, full: null });
    const { accessToken } = huddleSession() ?? { accessToken: null };
    try {
        const answer = await requestJoin(accessToken, channelId).catch((error: HuddleRefused) => {
            // It ended between the click and the answer: asked again, a new one starts.
            if (error.code === "huddle_ended") return requestJoin(accessToken, channelId);
            throw error;
        });
        if (mine !== turn) return;
        const { call } = callState();
        if (call && call.channelId !== channelId) finish();
        setCallState({
            joining: null,
            call: {
                channelId,
                chatName,
                huddleId: answer.huddle.huddleId,
                phase: "connecting",
                joinedAt: null,
                brokenAt: null,
                aloneSince: null,
                people: [],
                problem: null,
                soundBlocked: false,
                fullView: false,
            },
        });
        await open(answer, { microphone: true, camera: false });
    } catch (error) {
        if (mine !== turn) return;
        setCallState({ joining: null });
        sayRefused(
            channelId,
            error instanceof HuddleRefused ? error : new HuddleRefused("failed")
        );
        void refreshLiveHuddles();
    }
};

export const leave = () => finish();

/** "Rejoin", and "Move it here": the same huddle, never a new one in its place. */
export const rejoin = () => {
    const { call } = callState();
    if (!call) return;
    dropLine();
    turn += 1;
    tries = 1;
    const back = call.phase === "moved" ? "connecting" : "lost";
    patchCall({ phase: back, brokenAt: back === "lost" ? call.brokenAt : null });
    void comeBack(turn);
};

const setDevice = async (device: DeviceName, on: boolean): Promise<DeviceProblem | null> => {
    const mine = turn;
    const used = line;
    if (!used) return null;
    if (device !== "screen") wanted[device] = on;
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
        problem = { device, trouble };
        if (device !== "screen") wanted[device] = false;
    }
    if (mine !== turn) return null;
    const shown = callState().call?.problem;
    if (problem || shown?.device === device) patchCall({ problem });
    return problem;
};

/** Turns it on or off. Answers the problem, if there was one. */
export const toggleDevice = (device: DeviceName): Promise<DeviceProblem | null> => {
    const me = callState().call?.people.find((person) => person.isMe);
    if (!me) return Promise.resolve(null);
    const isOn = { microphone: me.micOn, camera: me.camera, screen: me.screen }[device];
    return setDevice(device, !isOn);
};

export const startSound = () => line?.room.startSound();

// A place whose person we did not know is named by the list we asked for.
subscribeLiveHuddles(() => {
    if (line && callState().call?.people.some((person) => person.userId === null)) showPeople();
});
window.addEventListener("online", () => {
    if (callState().call?.phase === "lost") rejoin();
});
