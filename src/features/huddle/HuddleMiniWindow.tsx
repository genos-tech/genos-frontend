import { useEffect, useMemo, type ReactNode } from "react";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { Box } from "@mui/joy";
import { createPortal } from "react-dom";
import { prefixer } from "stylis";
import rtlPlugin from "stylis-plugin-rtl";

import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { callTime, useNow } from "./callClock";
import { useCallKeys } from "./callKeys";
import { useHandUp } from "./callSignals";
import { DeviceControls, LeaveControl } from "./HuddleControls";
import { HuddleFace } from "./HuddleFace";
import { Video } from "./HuddleVideo";
import { closeMiniWindow, useMiniWindow } from "./miniWindow";
import { SignalMarks } from "./SignalMarks";
import type { Call, CallPerson, DeviceName } from "./types";

const MAX_FACES = 6;

/** Others first, me last. Somebody who speaks is never among those left out. */
const facesToShow = (people: readonly CallPerson[]): CallPerson[] => {
    const ordered = [...people].sort((a, b) => Number(a.isMe) - Number(b.isMe));
    const shown = ordered.slice(0, MAX_FACES);
    const unseen = ordered.slice(MAX_FACES).find((person) => person.speaking);
    if (unseen && !shown.some((person) => person.speaking)) shown[MAX_FACES - 1] = unseen;
    return shown;
};

const Face = ({ person }: { person: CallPerson }) => {
    const { people, live } = useTranslation(withHuddle).t.huddle;
    const handUp = useHandUp(person);
    const resolved = useResolvedUserName(person.userId, people.someone);
    const name = person.isMe ? people.you : resolved;
    const said = person.speaking
        ? fmt(people.speaking, { name })
        : person.micOn
          ? name
          : fmt(people.muted, { name });
    return (
        <Box
            aria-label={handUp ? fmt(live.handUp, { name: said }) : said}
            component="li"
            title={name}
            sx={{
                position: "relative",
                display: "grid",
                placeItems: "center",
                minWidth: 0,
                minHeight: 56,
                overflow: "hidden",
                borderRadius: g.radius.sm,
                background: g.surface.default,
                border: `1px solid ${person.speaking ? g.accent.solid : g.border.default}`,
            }}
        >
            {person.camera ? (
                <Video fit="cover" mirrored={person.isMe} picture={person.camera} />
            ) : (
                <HuddleFace size="md" speaking={person.speaking} userId={person.userId} />
            )}
            <SignalMarks person={person} />
        </Box>
    );
};

/** What the person in the small window has to know, in the words of the line. */
const useStatus = (call: Call, mutedSpeech: boolean): string => {
    const { messages, problems, live } = useTranslation(withHuddle).t.huddle;
    if (call.phase === "connecting") return messages.connecting;
    if (call.phase === "reconnecting") return messages.lost;
    if (call.phase === "lost") return call.retriesStopped ? messages.lostStopped : messages.lost;
    if (call.soundBlocked) return messages.soundBlocked;
    if (call.problem) return problems[call.problem.device][call.problem.trouble];
    return mutedSpeech ? live.muted : "";
};

/** Styles of what is drawn in the other window go into that window. */
const InWindow = ({ target, children }: { target: Window; children: ReactNode }) => {
    const cache = useMemo(
        () =>
            createCache({
                key: "gp-mini",
                container: target.document.head,
                stylisPlugins:
                    target.document.documentElement.dir === "rtl"
                        ? [prefixer, rtlPlugin]
                        : [prefixer],
            }),
        [target]
    );
    return createPortal(
        <CacheProvider value={cache}>{children}</CacheProvider>,
        target.document.body
    );
};

type Props = {
    call: Call;
    onToggle: (device: DeviceName) => void;
    /** I am speaking with the microphone off. */
    mutedSpeech?: boolean;
};

const Content = ({ call, onToggle, mutedSpeech = false }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const now = useNow(true);
    const status = useStatus(call, mutedSpeech);
    const faces = facesToShow(call.people);
    const more = call.people.length - faces.length;
    return (
        <Box
            aria-label={fmt(words.region, { chat: call.chatName })}
            component="main"
            sx={{
                position: "fixed",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                gap: 0.75,
                p: 1,
                background: g.bg.default,
                color: g.text.primary,
            }}
        >
            <Box sx={{ ...type("body-xs"), display: "flex", gap: 1, minWidth: 0 }}>
                <Box
                    component="span"
                    sx={{
                        fontWeight: 500,
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}
                >
                    <bdi>{call.chatName}</bdi>
                </Box>
                {more > 0 && (
                    <Box component="span" dir="ltr" sx={{ color: g.text.secondary }}>
                        +{more}
                    </Box>
                )}
                {call.joinedAt !== null && (
                    <Box
                        component="span"
                        role="timer"
                        sx={{ color: g.text.secondary, fontVariantNumeric: "tabular-nums" }}
                    >
                        {callTime(now - call.joinedAt)}
                    </Box>
                )}
            </Box>
            <Box
                component="ul"
                sx={{
                    listStyle: "none",
                    m: 0,
                    p: 0,
                    flex: 1,
                    minHeight: 0,
                    overflow: "auto",
                    display: "grid",
                    gap: 0.75,
                    gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, faces.length))}, minmax(0, 1fr))`,
                    gridAutoRows: "minmax(56px, 1fr)",
                }}
            >
                {faces.map((person) => (
                    <Face key={person.id} person={person} />
                ))}
            </Box>
            <Box
                aria-live="polite"
                role="status"
                sx={{ ...type("body-xs"), color: g.warning.text, textAlign: "center" }}
            >
                {status}
            </Box>
            <Box sx={{ display: "flex", justifyContent: "center", gap: 1 }}>
                <DeviceControls call={call} noShare onToggle={onToggle} />
                <LeaveControl />
            </Box>
        </Box>
    );
};

/** The call in its small window, while that is open. It goes when the call goes (MIP-3961). */
export const HuddleMiniWindow = (props: Props) => {
    const target = useMiniWindow();
    useCallKeys(props.onToggle, target);
    useEffect(() => closeMiniWindow, []);
    const { chatName } = props.call;
    useEffect(() => {
        if (target) target.document.title = chatName;
    }, [target, chatName]);
    if (!target) return null;
    return (
        <InWindow target={target}>
            <Content {...props} />
        </InWindow>
    );
};
