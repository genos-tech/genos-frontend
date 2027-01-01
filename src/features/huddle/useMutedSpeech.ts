/**
 * "You are muted" while I speak (MIP-3963). My voice is measured here, in the browser: this audio
 * is connected to nothing that sends or plays it.
 */
import { useEffect, useRef, useState } from "react";

import { microphoneTrack } from "./callController";
import { huddlePrefs } from "./prefs";
import type { Call } from "./types";

const EVERY_MS = 100;
/** Loud enough to be a voice close to the microphone. */
const VOICE = 0.04;
/** While another person talks, what my speakers give back must not count: louder is asked. */
const VOICE_OVER_OTHERS = 0.1;
/** This many loud moments in the last second. A cough or a key press has fewer. */
const LOUD_ENOUGH = 5;
/** The hint stays this long after the last word. */
const SAID_MS = 4000;

/** A microphone to listen to without asking for anything: only once it was allowed. */
const openMicrophone = async (): Promise<MediaStreamTrack | null> => {
    const running = microphoneTrack();
    if (running && running.readyState === "live") {
        // A copy has its own switch: the one in the call stays off.
        const copy = running.clone();
        copy.enabled = true;
        return copy;
    }
    const permission = await navigator.permissions
        ?.query({ name: "microphone" as PermissionName })
        .catch(() => null);
    if (permission?.state !== "granted") return null;
    const { microphone } = huddlePrefs();
    const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, ...(microphone && { deviceId: microphone }) },
    });
    return stream.getAudioTracks()[0] ?? null;
};

export const useMutedSpeech = (call: Call): boolean => {
    const me = call.people.find((person) => person.isMe);
    const listening = call.phase === "connected" && me !== undefined && !me.micOn;
    const othersSpeak = useRef(false);
    othersSpeak.current = call.people.some((person) => !person.isMe && person.speaking);
    const [spoke, setSpoke] = useState(false);

    useEffect(() => {
        if (!listening || typeof AudioContext === "undefined") return undefined;
        let isOver = false;
        let stop = () => {};
        void openMicrophone()
            .then((track) => {
                if (!track) return;
                if (isOver) return track.stop();
                const context = new AudioContext();
                const analyser = context.createAnalyser();
                analyser.fftSize = 512;
                context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
                void context.resume?.().catch(() => {});
                const wave = new Uint8Array(analyser.fftSize);
                const recent: boolean[] = [];
                let until = 0;
                const timer = setInterval(() => {
                    analyser.getByteTimeDomainData(wave);
                    let sum = 0;
                    for (const sample of wave) sum += ((sample - 128) / 128) ** 2;
                    const loud = othersSpeak.current ? VOICE_OVER_OTHERS : VOICE;
                    recent.push(Math.sqrt(sum / wave.length) > loud);
                    if (recent.length > 1000 / EVERY_MS) recent.shift();
                    if (recent.filter(Boolean).length >= LOUD_ENOUGH) until = Date.now() + SAID_MS;
                    setSpoke(Date.now() < until);
                }, EVERY_MS);
                stop = () => {
                    clearInterval(timer);
                    track.stop();
                    void context.close().catch(() => {});
                };
            })
            .catch(() => {});
        return () => {
            isOver = true;
            stop();
            setSpoke(false);
        };
    }, [listening]);

    return listening && spoke;
};
