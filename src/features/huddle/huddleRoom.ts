/**
 * LiveKit, behind the few words the call needs (MIP-3532). The only file that imports
 * `livekit-client`; it is fetched when a huddle opens, never before.
 */
import {
    DisconnectReason,
    MediaDeviceFailure,
    Room,
    RoomEvent,
    setLogLevel,
    Track,
    VideoPresets,
    type LocalTrack,
    type LocalVideoTrack,
    type Participant,
} from "livekit-client";

import { canBlur } from "./browserKind";
import { huddlePrefs, type VideoQuality } from "./prefs";
import type { CallPerson, CameraTrouble, DeviceTrouble } from "./types";

setLogLevel("warn");

/** What a closed connection means for the person. */
export type CloseReason =
    /** Another tab or device joined with my place. Joining again would throw that one out. */
    | "moved"
    /** The server took me out: I left the chat, or my sessions were ended. */
    | "removed"
    | "ended"
    /** Everything else is a connection that broke: the only case that joins again by itself. */
    | "lost";

export const closeReasonOf = (reason: DisconnectReason | undefined): CloseReason => {
    switch (reason) {
        case DisconnectReason.DUPLICATE_IDENTITY:
            return "moved";
        case DisconnectReason.PARTICIPANT_REMOVED:
            return "removed";
        case DisconnectReason.ROOM_DELETED:
        case DisconnectReason.ROOM_CLOSED:
            return "ended";
        default:
            return "lost";
    }
};

export class DeviceFailed extends Error {
    constructor(readonly trouble: CameraTrouble) {
        super(trouble);
        this.name = "DeviceFailed";
    }
}

const troubleOf = (error: unknown): DeviceTrouble => {
    switch (MediaDeviceFailure.getFailure(error)) {
        case MediaDeviceFailure.PermissionDenied:
            return "blocked";
        case MediaDeviceFailure.NotFound:
            return "missing";
        case MediaDeviceFailure.DeviceInUse:
            return "busy";
        default:
            return "other";
    }
};

const wantsBlur = (): boolean => huddlePrefs().blur && canBlur();

const blurTrack = async (track: LocalVideoTrack) => {
    const { createBlur } = await import("./blur");
    await track.setProcessor(createBlur());
};

export type RoomPerson = Omit<CallPerson, "userId">;

export type RoomEvents = {
    /** Somebody came, left, spoke, or changed their microphone, camera or screen. */
    onPeople: () => void;
    onReconnecting: () => void;
    onReconnected: () => void;
    /** Not called after `leave()`. */
    onClosed: (reason: CloseReason) => void;
    onSoundBlocked: (blocked: boolean) => void;
    /** A data message from somebody in the call. */
    onMessage?: (from: string, data: Uint8Array) => void;
    onArrived?: (id: string) => void;
    onGone?: (id: string) => void;
};

export type HuddleRoom = {
    connect: (url: string, token: string) => Promise<void>;
    people: () => RoomPerson[];
    /** These three throw `DeviceFailed`. */
    setMicrophone: (on: boolean) => Promise<void>;
    setCamera: (on: boolean) => Promise<void>;
    setScreen: (on: boolean) => Promise<void>;
    /**
     * Puts the blur on the running camera, or takes it off, as the setting says now. A blur that
     * does not start turns the camera off and throws `DeviceFailed`.
     */
    matchBlur: () => Promise<void>;
    /** Call it from a click: some browsers play nothing before one. */
    startSound: () => Promise<void>;
    leave: () => void;
    /** Hold to talk (MIP-3963): the microphone is heard only while `on`. Throws `DeviceFailed`. */
    talk: (on: boolean) => Promise<void>;
    /** My microphone as the browser gives it, once it was opened. */
    microphoneTrack: () => MediaStreamTrack | null;
    /** Throws `DeviceFailed`. An empty id is the computer's default. */
    switchDevice: (kind: MediaDeviceKind, deviceId: string) => Promise<void>;
    /** Whether the call token allows data messages. */
    canSend: () => boolean;
    send: (data: Uint8Array, to?: string) => Promise<void>;
};

/** Data messages of this app in a call. */
const TOPIC = "genos";

const RESOLUTIONS: Record<VideoQuality, (typeof VideoPresets)["h720"]["resolution"]> = {
    low: VideoPresets.h360.resolution,
    standard: VideoPresets.h720.resolution,
    high: VideoPresets.h1080.resolution,
};

/** A blip that mends itself this fast is not worth a message. */
const BLIP_MS = 1500;

const picture = (participant: Participant, source: Track.Source) => {
    const publication = participant.getTrackPublication(source);
    return publication && !publication.isMuted ? (publication.videoTrack ?? null) : null;
};

export const createHuddleRoom = (events: RoomEvents): HuddleRoom => {
    // adaptiveStream: a picture nobody looks at is not sent. dynacast: nor made.
    // The devices, the noise removal and the video quality are this computer's choices. A device that is
    // gone gives way to the default: a plain device id is a wish, not a demand.
    const { microphone, camera, speaker, noiseRemoval, videoQuality } = huddlePrefs();
    const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
            deviceId: microphone || undefined,
            echoCancellation: true,
            autoGainControl: true,
            noiseSuppression: noiseRemoval,
            voiceIsolation: noiseRemoval,
        },
        videoCaptureDefaults: {
            deviceId: camera || undefined,
            resolution: RESOLUTIONS[videoQuality],
        },
        ...(speaker && { audioOutput: { deviceId: speaker } }),
    });
    const speakers = document.createElement("div");
    speakers.hidden = true;
    document.body.append(speakers);
    let left = false;
    /** Cameras and screens the browser gave us that the others do not get yet. */
    const waiting = new Set<LocalTrack>();
    const starting = new Map<Track.Source, Promise<void>>();
    let blip: ReturnType<typeof setTimeout> | undefined;
    /** The key or button that talks is down. */
    let talking = false;
    /** The first microphone on its way in, started by holding to talk. */
    let opening: Promise<void> | null = null;
    let openingTrack: LocalTrack | null = null;

    const close = () => {
        clearTimeout(blip);
        speakers.remove();
    };
    const device = async (change: Promise<unknown>) => {
        try {
            await change;
        } catch (error) {
            throw error instanceof DeviceFailed ? error : new DeviceFailed(troubleOf(error));
        } finally {
            if (!left) events.onPeople();
        }
    };

    /**
     * Turns a camera or a screen on. The browser may take its time, or ask first; given after
     * `leave()`, it is let go at once instead of waiting for a connection that will not come.
     */
    const start = (
        source: Track.Source,
        ask: () => Promise<LocalTrack[]>,
        again: () => Promise<unknown>
    ): Promise<void> => {
        const running = starting.get(source);
        if (running) return running;
        const work = async () => {
            // A blur on its way to this camera is there before the camera is looked at.
            if (source === Track.Source.Camera && fitting) await fitting.catch(() => undefined);
            const publication = room.localParticipant.getTrackPublication(source);
            if (publication) {
                const isCamera = source === Track.Source.Camera;
                const isBlurred = Boolean(publication.videoTrack?.getProcessor?.());
                if (!isCamera || isBlurred === wantsBlur()) {
                    await again();
                    return;
                }
                // Switched back on it would send a frame before the blur changed: opened anew.
                await room.localParticipant.unpublishTrack(publication.track as LocalTrack);
            }
            const tracks = await ask();
            try {
                for (const track of tracks) {
                    waiting.add(track);
                    // Before it is sent, so that no frame goes out unblurred.
                    if (source === Track.Source.Camera && !left && wantsBlur()) {
                        await blurTrack(track as LocalVideoTrack).catch((error) => {
                            // Leaving stops the track under the blur, and a blur that was
                            // switched off meanwhile is no longer asked for.
                            if (left || !wantsBlur()) return;
                            console.warn("[huddle] the background blur did not start", error);
                            throw new DeviceFailed("blur");
                        });
                    }
                    if (!left) await room.localParticipant.publishTrack(track);
                }
            } catch (error) {
                tracks.forEach((track) => track.stop());
                throw error;
            } finally {
                tracks.forEach((track) => waiting.delete(track));
                if (left) tracks.forEach((track) => track.stop());
            }
        };
        const started = work().finally(() => starting.delete(source));
        starting.set(source, started);
        return started;
    };
    const fitBlur = async () => {
        await starting.get(Track.Source.Camera)?.catch(() => undefined);
        const me = room.localParticipant;
        const publication = me.getTrackPublication(Track.Source.Camera);
        const track = publication?.videoTrack as LocalVideoTrack | undefined;
        // A camera that is off gets it when it is switched on again.
        if (left || !track || publication?.isMuted) return;
        const wanted = wantsBlur();
        if (Boolean(track.getProcessor()) === wanted) return;
        if (!wanted) {
            await track.stopProcessor();
            return;
        }
        // Nothing is sent while the blur loads, which can take a while.
        await track.pauseUpstream();
        try {
            fitting = blurTrack(track);
            await fitting;
        } catch (error) {
            // Left, or the camera was turned off meanwhile: switching it on again starts over.
            if (left || publication?.isMuted) return;
            if (!wantsBlur()) {
                await track.resumeUpstream();
                return;
            }
            console.warn("[huddle] the background blur did not start", error);
            await me.setCameraEnabled(false);
            throw new DeviceFailed("blur");
        } finally {
            fitting = null;
        }
        await track.resumeUpstream();
    };
    /** The blur being put on the camera that is sent. */
    let fitting: Promise<unknown> | null = null;
    /** One change of the blur at a time, so that the last choice is the one that stands. */
    let blurring: Promise<void> = Promise.resolve();
    /** Turns it off, also when it is only starting. */
    const stop = async (source: Track.Source, off: () => Promise<unknown>) => {
        await starting.get(source)?.catch(() => undefined);
        await off();
    };

    /** Opened by holding to talk: muted again before it is sent when the key is up by then. */
    const openToTalk = async () => {
        const tracks = await room.localParticipant.createTracks({ audio: true });
        try {
            for (const track of tracks) {
                waiting.add(track);
                openingTrack = track;
                if (!talking) await track.mute();
                if (!left) await room.localParticipant.publishTrack(track);
                if (!talking) await track.mute();
            }
        } catch (error) {
            tracks.forEach((track) => track.stop());
            throw error;
        } finally {
            openingTrack = null;
            tracks.forEach((track) => waiting.delete(track));
            if (left) tracks.forEach((track) => track.stop());
        }
    };
    const talk = async (on: boolean) => {
        const me = room.localParticipant;
        talking = on;
        if (!on) await openingTrack?.mute();
        if (opening) {
            await opening;
            if (talking !== on) return;
        }
        if (me.getTrackPublication(Track.Source.Microphone)) {
            await me.setMicrophoneEnabled(talking);
        } else if (on) {
            opening = openToTalk().finally(() => (opening = null));
            await opening;
        }
    };

    for (const event of [
        RoomEvent.ParticipantConnected,
        RoomEvent.ParticipantDisconnected,
        RoomEvent.ActiveSpeakersChanged,
        RoomEvent.TrackMuted,
        RoomEvent.TrackUnmuted,
        RoomEvent.LocalTrackPublished,
        RoomEvent.LocalTrackUnpublished,
        RoomEvent.TrackUnpublished,
    ] as const) {
        room.on(event, () => events.onPeople());
    }
    room.on(RoomEvent.DataReceived, (data, participant, _kind, topic) => {
        if (participant && topic === TOPIC) events.onMessage?.(participant.identity, data);
    });
    room.on(RoomEvent.ParticipantConnected, (participant) =>
        events.onArrived?.(participant.identity)
    );
    room.on(RoomEvent.ParticipantDisconnected, (participant) =>
        events.onGone?.(participant.identity)
    );
    room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) speakers.append(track.attach());
        events.onPeople();
    });
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) track.detach().forEach((element) => element.remove());
        events.onPeople();
    });
    room.on(RoomEvent.AudioPlaybackStatusChanged, () =>
        events.onSoundBlocked(!room.canPlaybackAudio)
    );
    room.on(RoomEvent.SignalReconnecting, () => {
        clearTimeout(blip);
        blip = setTimeout(events.onReconnecting, BLIP_MS);
    });
    room.on(RoomEvent.Reconnecting, () => {
        clearTimeout(blip);
        events.onReconnecting();
    });
    room.on(RoomEvent.Reconnected, () => {
        clearTimeout(blip);
        events.onReconnected();
    });
    room.on(RoomEvent.Disconnected, (reason) => {
        close();
        // A phone that puts the page to sleep closes the call without `leave()`: that is "lost".
        if (!left) events.onClosed(closeReasonOf(reason));
    });

    return {
        connect: (url, token) => room.connect(url, token),
        people: () =>
            [...room.remoteParticipants.values(), room.localParticipant].map((participant) => ({
                id: participant.identity,
                isMe: participant.isLocal,
                speaking: participant.isSpeaking,
                micOn: participant.isMicrophoneEnabled,
                camera: picture(participant, Track.Source.Camera),
                screen: picture(participant, Track.Source.ScreenShare),
            })),
        setMicrophone: (on) => {
            const set = () => room.localParticipant.setMicrophoneEnabled(on);
            return device(opening ? opening.catch(() => undefined).then(set) : set());
        },
        talk: (on) => device(talk(on)),
        microphoneTrack: () =>
            room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track
                ?.mediaStreamTrack ?? null,
        // A wish, not a demand: a device that just went away gives way to another.
        switchDevice: (kind, deviceId) => {
            const fallback = kind === "audiooutput" ? "" : "default";
            return device(room.switchActiveDevice(kind, deviceId || fallback, false));
        },
        canSend: () => room.localParticipant.permissions?.canPublishData === true,
        send: (data, to) =>
            room.localParticipant.publishData(data as Uint8Array<ArrayBuffer>, {
                reliable: true,
                topic: TOPIC,
                ...(to && { destinationIdentities: [to] }),
            }),
        setCamera: (on) => {
            const me = room.localParticipant;
            const set = () => me.setCameraEnabled(on);
            const ask = () => me.createTracks({ video: true });
            return device(
                on ? start(Track.Source.Camera, ask, set) : stop(Track.Source.Camera, set)
            );
        },
        // Picture only: the join token allows no sound from a shared screen.
        setScreen: (on) => {
            const me = room.localParticipant;
            const set = () => me.setScreenShareEnabled(on, { audio: false });
            const ask = () => me.createScreenTracks({ audio: false });
            return device(
                on
                    ? start(Track.Source.ScreenShare, ask, set)
                    : stop(Track.Source.ScreenShare, set)
            );
        },
        matchBlur: () => {
            blurring = blurring.catch(() => undefined).then(fitBlur);
            return device(blurring);
        },
        startSound: () => room.startAudio(),
        leave: () => {
            left = true;
            close();
            waiting.forEach((track) => track.stop());
            void room.disconnect();
        },
    };
};
