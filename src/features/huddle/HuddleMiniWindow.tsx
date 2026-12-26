import { useEffect, useMemo, useRef, type ReactNode } from "react";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import { Box, Button } from "@mui/joy";
import { createPortal } from "react-dom";
import { prefixer } from "stylis";
import rtlPlugin from "stylis-plugin-rtl";

import { TooltipHoldContext } from "../../components/ui/AppTooltip";
import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { channelService } from "../../services/channel/channelService";
import { focusRing, g, type } from "../../theme/tokens";
import { callTime, useNow } from "./callClock";
import { useCallKeys } from "./callKeys";
import { useCallMessage, type CallActions } from "./callMessage";
import { useHandUp } from "./callSignals";
import { patchCall } from "./callStore";
import { joinHuddle } from "./huddle";
import { Control, DeviceControls, LeaveControl } from "./HuddleControls";
import { HuddleFace } from "./HuddleFace";
import { HuddleMessage } from "./HuddleMessage";
import { Video } from "./HuddleVideo";
import { huddleSession } from "./liveHuddles";
import { miniWindow } from "./miniWindow";
import { closeRing, dismissRing, useRings, type Ring } from "./ringing";
import { SignalMarks } from "./SignalMarks";
import type { Call, CallPerson } from "./types";

const MAX_FACES = 6;

/** Others first, me last. Somebody who speaks is never among those left out. */
const facesToShow = (people: readonly CallPerson[]): CallPerson[] => {
    const ordered = [...people].sort((a, b) => Number(a.isMe) - Number(b.isMe));
    const shown = ordered.slice(0, MAX_FACES);
    const unseen = ordered.slice(MAX_FACES).find((person) => person.speaking);
    if (unseen && !shown.some((person) => person.speaking)) shown[MAX_FACES - 1] = unseen;
    return shown;
};

const Face = ({ person, small }: { person: CallPerson; small: boolean }) => {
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
                minHeight: small ? 0 : 56,
                overflow: "hidden",
                borderRadius: g.radius.sm,
                background: g.surface.default,
                border: `1px solid ${person.speaking ? g.accent.solid : g.border.default}`,
            }}
        >
            {person.camera ? (
                <Video fit="cover" mirrored={person.isMe} picture={person.camera} />
            ) : (
                <HuddleFace
                    size={small ? "sm" : "md"}
                    speaking={person.speaking}
                    userId={person.userId}
                />
            )}
            <SignalMarks person={person} />
        </Box>
    );
};

/** A shared screen as the large picture; my own is a note, not my screen inside itself. */
const Screen = ({ person, onStop }: { person: CallPerson; onStop: () => void }) => {
    const { people, controls } = useTranslation(withHuddle).t.huddle;
    const name = useResolvedUserName(person.userId, people.someone);
    return (
        <Box
            sx={{
                position: "relative",
                display: "grid",
                placeContent: "center",
                justifyItems: "center",
                gap: 0.75,
                flex: 1,
                minHeight: 60,
                overflow: "hidden",
                borderRadius: g.radius.sm,
                background: g.bg.subtle,
                border: `1px solid ${g.border.default}`,
            }}
        >
            {person.isMe ? (
                <>
                    <Box sx={{ ...type("body-xs"), textAlign: "center", px: 1 }}>
                        {people.youShare}
                    </Box>
                    <Button size="sm" variant="outlined" onClick={onStop}>
                        {controls.stopShare}
                    </Button>
                </>
            ) : (
                <>
                    {person.screen && <Video fit="contain" picture={person.screen} />}
                    <Box
                        sx={{
                            ...type("body-xs"),
                            position: "absolute",
                            insetInlineStart: 4,
                            bottom: 4,
                            maxWidth: "calc(100% - 8px)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            px: 0.5,
                            borderRadius: g.radius.xs,
                            background: g.surface.raised,
                        }}
                    >
                        {fmt(people.screenOf, { name })}
                    </Box>
                </>
            )}
        </Box>
    );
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

type Props = CallActions & { call: Call };

/** Somebody calls me meanwhile: said here too, since the page may be behind other apps. */
const Ringing = ({ ring }: { ring: Ring }) => {
    const { ring: words, people } = useTranslation(withHuddle).t.huddle;
    const name = useResolvedUserName(ring.callerId, people.someone);
    // Outside a direct message the line, and the call, carry the chat's name.
    const chat =
        ring.channelKind === 1
            ? ""
            : (channelService.getSnapshot().channels.get(ring.channelId)?.title ?? "");
    const join = () => {
        closeRing(ring.huddleId);
        // What joining asks, it asks in the page.
        window.focus();
        void joinHuddle(ring.channelId, chat || name);
    };
    return (
        <Box
            sx={{
                flexShrink: 0,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 0.75,
                p: 0.75,
                borderRadius: g.radius.sm,
                border: `1px solid ${g.accent.solid}`,
                background: g.surface.raised,
            }}
        >
            <Box role="alert" sx={{ ...type("body-xs"), flex: "1 1 100%", minWidth: 0 }}>
                <Box component="bdi" sx={{ fontWeight: 600 }}>
                    {name}
                </Box>{" "}
                {chat ? fmt(words.isCallingInto, { chat }) : words.isCalling}
            </Box>
            <Button
                color="neutral"
                size="sm"
                variant="outlined"
                onClick={() => dismissRing(ring.huddleId, huddleSession()?.accessToken ?? null)}
            >
                {words.notNow}
            </Button>
            <Button size="sm" onClick={join}>
                {words.join}
            </Button>
        </Box>
    );
};

const Content = ({ call, mutedSpeech, onAllow, onToggle }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const now = useNow(true);
    const message = useCallMessage(call, now, { mutedSpeech, onAllow, onToggle });
    const faces = facesToShow(call.people);
    const more = call.people.length - faces.length;
    const sharing = [...call.people]
        .sort((a, b) => Number(a.isMe) - Number(b.isMe))
        .find((person) => person.screen);
    // A direct message's ringing call; a quiet one asks for nothing here either.
    const ringing = useRings().rings.find((ring) => ring.state === "ringing" && !ring.quiet);
    const main = useRef<HTMLElement>(null);
    // The keyboard comes with the call.
    useEffect(() => main.current?.focus({ preventScroll: true }), []);
    return (
        <Box
            ref={main}
            aria-label={fmt(words.region, { chat: call.chatName })}
            component="main"
            tabIndex={-1}
            sx={{
                position: "fixed",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                gap: 0.75,
                p: 1,
                background: g.bg.default,
                color: g.text.primary,
                outline: "none",
                "& button:focus-visible": focusRing,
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
            {sharing && <Screen person={sharing} onStop={() => onToggle("screen")} />}
            <Box
                component="ul"
                sx={{
                    listStyle: "none",
                    m: 0,
                    p: 0,
                    minHeight: 0,
                    overflow: "auto",
                    display: "grid",
                    gap: 0.75,
                    ...(sharing
                        ? // The camera's own shape, so that a face is not cut.
                          {
                              flexShrink: 0,
                              gridAutoFlow: "column",
                              gridAutoColumns: "64px",
                              gridAutoRows: "48px",
                              justifyContent: "center",
                          }
                        : {
                              flex: 1,
                              gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, faces.length))}, minmax(0, 1fr))`,
                              gridAutoRows: "minmax(56px, 1fr)",
                          }),
                }}
            >
                {faces.map((person) => (
                    <Face key={person.id} person={person} small={Boolean(sharing)} />
                ))}
            </Box>
            {ringing && <Ringing ring={ringing} />}
            <Box
                aria-live="polite"
                role="status"
                sx={{
                    flexShrink: 0,
                    borderRadius: g.radius.sm,
                    ...(message?.warn && { background: g.warning.subtle, p: 0.5 }),
                }}
            >
                {message && <HuddleMessage message={message} compact />}
            </Box>
            <Box sx={{ display: "flex", justifyContent: "center", gap: 1, flexShrink: 0 }}>
                <DeviceControls call={call} noShare onToggle={onToggle} />
                <Control
                    icon={<OpenInFullRoundedIcon />}
                    label={words.controls.openCall}
                    onClick={() => {
                        patchCall({ window: "call" });
                        // The tab of Genos, if the browser lets a click here bring it forward.
                        window.focus();
                    }}
                />
                <LeaveControl />
            </Box>
        </Box>
    );
};

/** The call in its small window, which stays on top of other tabs and apps (MIP-3961). */
export const HuddleMiniWindow = (props: Props) => {
    const target = miniWindow();
    useCallKeys(props.onToggle, target);
    const { chatName } = props.call;
    useEffect(() => {
        if (target) target.document.title = chatName;
    }, [target, chatName]);
    if (!target) return null;
    return (
        <InWindow target={target}>
            {/* A tooltip would open in the page, not in this window. */}
            <TooltipHoldContext.Provider value>
                <Content {...props} />
            </TooltipHoldContext.Provider>
        </InWindow>
    );
};
