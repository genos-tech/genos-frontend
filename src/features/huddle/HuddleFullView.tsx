import { useEffect, useRef, useState } from "react";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import PresentToAllRoundedIcon from "@mui/icons-material/PresentToAllRounded";
import { Box, Button } from "@mui/joy";
import { createPortal } from "react-dom";
import { useLocation, useNavigationType } from "react-router-dom";

import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { channelService } from "../../services/channel/channelService";
import { focusRing, g, type } from "../../theme/tokens";
import { isImeComposing } from "../../utils/ime";
import { useNow } from "./callClock";
import { ComputerControls, PhoneControls } from "./CallControls";
import { useCallMessage, useRingingText, type CallActions } from "./callMessage";
import { useHandUp } from "./callSignals";
import { patchCall } from "./callStore";
import { useHuddleApp } from "./huddleApp";
import { HuddleCallHeader } from "./HuddleCallHeader";
import { HuddleFace } from "./HuddleFace";
import { HuddleSidePanel } from "./HuddleSidePanel";
import { Video } from "./HuddleVideo";
import { giveLineTheFocus } from "./lineFocus";
import { huddleSession } from "./liveHuddles";
import { SignalMarks } from "./SignalMarks";
import type { Call, CallPerson, DeviceName } from "./types";
import { useCallPanel } from "./useCallPanel";

/** Over the page and a phone's tab bar, under dialogs and menus (1300). */
const FULL_VIEW_Z_INDEX = 1290;

const label = {
    ...type("body-xs"),
    position: "absolute",
    insetInlineStart: 8,
    bottom: 8,
    maxWidth: "calc(100% - 16px)",
    display: "flex",
    alignItems: "center",
    gap: 0.5,
    px: 0.75,
    py: 0.25,
    borderRadius: g.radius.xs,
    background: g.surface.raised,
    color: g.text.primary,
} as const;

const tile = {
    position: "relative",
    display: "grid",
    placeItems: "center",
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
    borderRadius: g.radius.md,
    background: g.surface.default,
    border: `1px solid ${g.border.default}`,
} as const;

const useName = (person: CallPerson | undefined): string => {
    const { people } = useTranslation(withHuddle).t.huddle;
    const name = useResolvedUserName(person?.userId, people.someone);
    return person?.isMe ? people.you : name;
};

const Tile = ({ person, small }: { person: CallPerson; small: boolean }) => {
    const { people, live } = useTranslation(withHuddle).t.huddle;
    const name = useName(person);
    const handUp = useHandUp(person);
    const said = person.speaking
        ? fmt(people.speaking, { name })
        : person.micOn
          ? name
          : fmt(people.muted, { name });
    return (
        <Box
            aria-label={handUp ? fmt(live.handUp, { name: said }) : said}
            component="li"
            sx={{
                ...tile,
                ...(person.speaking && {
                    borderColor: g.accent.solid,
                    boxShadow: `inset 0 0 0 1px ${g.accent.solid}`,
                }),
            }}
        >
            {person.camera ? (
                <Video fit="cover" mirrored={person.isMe} picture={person.camera} />
            ) : (
                <HuddleFace
                    size={small ? "lg" : "xl"}
                    speaking={person.speaking}
                    userId={person.userId}
                />
            )}
            {person.speaking && person.camera && (
                <Box
                    sx={{
                        position: "absolute",
                        inset: 0,
                        borderRadius: "inherit",
                        boxShadow: `inset 0 0 0 2px ${g.accent.solid}`,
                    }}
                />
            )}
            <SignalMarks person={person} />
            <Box sx={label} aria-hidden>
                {!person.micOn && (
                    <MicOffRoundedIcon
                        sx={{ fontSize: 14, flexShrink: 0, color: g.danger.text }}
                    />
                )}
                <Box
                    component="span"
                    sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                    <bdi>{name}</bdi>
                </Box>
            </Box>
        </Box>
    );
};

const SharedScreen = ({ person, onStop }: { person: CallPerson; onStop: () => void }) => {
    const { people, controls } = useTranslation(withHuddle).t.huddle;
    const name = useName(person);
    return (
        <Box sx={{ ...tile, background: g.bg.subtle, flex: 1 }}>
            {person.isMe ? (
                // My own screen inside itself would be an endless tunnel.
                <Box sx={{ display: "grid", justifyItems: "center", gap: 1.5, p: 2 }}>
                    <PresentToAllRoundedIcon sx={{ fontSize: 32, color: g.accent.text }} />
                    <Box sx={{ ...type("title-md"), color: g.text.primary, textAlign: "center" }}>
                        {people.youShare}
                    </Box>
                    <Button size="sm" variant="outlined" onClick={onStop}>
                        {controls.stopShare}
                    </Button>
                </Box>
            ) : (
                <>
                    {person.screen && <Video fit="contain" picture={person.screen} />}
                    <Box sx={label}>{fmt(people.screenOf, { name })}</Box>
                </>
            )}
        </Box>
    );
};

const columnsFor = (count: number, isMobile: boolean, isRoomy: boolean): number => {
    // On a phone two stand side by side only while the panel is under them.
    if (isMobile) return count <= (isRoomy ? 2 : 1) ? 1 : 2;
    if (count <= 1) return 1;
    if (count <= 4) return 2;
    if (count <= 9) return 3;
    return count <= 16 ? 4 : 5;
};

type StageProps = {
    call: Call;
    /** No panel takes a part of the window. */
    isRoomy: boolean;
    onToggle: (device: DeviceName) => void;
};

/** Everybody's picture, and a shared screen large. */
const Stage = ({ call, isRoomy, onToggle }: StageProps) => {
    const isMobile = useIsMobile();
    // Others first, me last, in the order they came: a grid that moved with every word would be
    // unreadable.
    const people = [...call.people].sort((a, b) => Number(a.isMe) - Number(b.isMe));
    // Somebody else's screen before my own, which I see anyway.
    const sharing = people.find((person) => person.screen);
    const count = people.length;
    const columns = columnsFor(count, isMobile, isRoomy);

    return (
        <>
            {sharing && <SharedScreen person={sharing} onStop={() => onToggle("screen")} />}
            <Box
                component="ul"
                sx={{
                    listStyle: "none",
                    m: 0,
                    p: 0,
                    display: "grid",
                    gap: 1.25,
                    minHeight: 0,
                    overflow: "auto",
                    overscrollBehavior: "contain",
                    ...(sharing
                        ? isMobile
                            ? { gridAutoFlow: "column", gridAutoColumns: "110px", height: 110 }
                            : { width: 200, gridAutoRows: "132px", flexShrink: 0 }
                        : {
                              flex: 1,
                              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                              gridAutoRows: "minmax(120px, 1fr)",
                              // The shape of a camera's picture, so that a tall place does not
                              // cut the sides off a face.
                              "& > li": {
                                  aspectRatio: "4 / 3",
                                  alignSelf: "center",
                                  width: "100%",
                                  maxHeight: "100%",
                              },
                          }),
                }}
            >
                {people.map((person) => (
                    <Tile key={person.id} person={person} small={Boolean(sharing) || count > 9} />
                ))}
            </Box>
        </>
    );
};

/** The person I ring, in a direct message: its other member. */
const personCalled = (channelId: string): string | null => {
    const members = channelService.getSnapshot().membersByChannel.get(channelId);
    const me = huddleSession()?.userId;
    return members?.find((member) => member.userId !== me)?.userId ?? null;
};

/** Alone in a call that rings: who is called in the middle, my own picture small. */
const Calling = ({ call, now }: { call: Call; now: number }) => {
    const isMobile = useIsMobile();
    const text = useRingingText(call, now);
    const me = call.people.find((person) => person.isMe);
    return (
        <Box data-testid="huddle-calling" sx={{ ...tile, flex: 1, background: g.bg.subtle }}>
            {/* The header's live region says it to a screen reader. */}
            <Box sx={{ display: "grid", justifyItems: "center", gap: 2, p: 2 }} aria-hidden>
                <HuddleFace
                    size="xxl"
                    speaking={now < (call.ringingUntil ?? 0)}
                    userId={personCalled(call.channelId)}
                />
                <Box sx={{ ...type("title-md"), color: g.text.primary, textAlign: "center" }}>
                    <bdi>{text}</bdi>
                </Box>
            </Box>
            {me && (
                <Box
                    component="ul"
                    sx={{
                        listStyle: "none",
                        m: 0,
                        p: 0,
                        position: "absolute",
                        insetInlineEnd: 12,
                        bottom: 12,
                        width: isMobile ? 112 : 192,
                        height: isMobile ? 84 : 112,
                        display: "grid",
                    }}
                >
                    <Tile person={me} small />
                </Box>
            )}
        </Box>
    );
};

type Props = CallActions & {
    call: Call;
    /** A dialog is open: the line above it stands in for the header. */
    covered?: boolean;
};

/** The call window: a header, everybody's picture, a panel beside them and one row of controls
 *  (MIP-3532). */
export const HuddleFullView = ({
    call,
    covered = false,
    mutedSpeech,
    onAllow,
    onToggle,
}: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const isMobile = useIsMobile();
    const now = useNow(true);
    const message = useCallMessage(call, now, { mutedSpeech, onAllow, onToggle });
    const view = useRef<HTMLDivElement>(null);
    // What had the keyboard when this opened, read before the line that held it is gone.
    const [before] = useState(() => document.activeElement as HTMLElement | null);
    const app = useHuddleApp();
    const panel = useCallPanel(call, app, isMobile);
    const { pathname } = useLocation();
    const navigation = useNavigationType();
    const drawn = useRef(pathname);
    // The address can be ahead of what is drawn: a join that goes to its chat at the same moment is
    // on its way there already.
    const arriving = useRef(window.location.pathname);

    // A link followed from a toast or a shortcut: the person wants to see that page. A redirect,
    // which takes the place of a page, is not one.
    useEffect(() => {
        if (pathname === drawn.current) return;
        drawn.current = pathname;
        const expected = arriving.current;
        arriving.current = "";
        if (pathname !== expected && navigation !== "REPLACE") {
            patchCall({ window: "bar" });
        }
    }, [pathname, navigation]);

    useEffect(() => {
        const page = document.querySelector<HTMLElement>(".main-container");
        page?.setAttribute("inert", "");
        view.current?.focus({ preventScroll: true });
        const onKey = (event: KeyboardEvent) => {
            // A dialog or menu on top keeps its own Escape.
            const isMine =
                event.target === document.body || view.current?.contains(event.target as Node);
            if (event.key !== "Escape" || event.defaultPrevented || !isMine) return;
            // Escape in the message box while a word is being composed ends the word.
            if (isImeComposing(event)) return;
            event.preventDefault();
            event.stopPropagation();
            patchCall({ window: "bar" });
        };
        window.addEventListener("keydown", onKey, true);
        return () => {
            window.removeEventListener("keydown", onKey, true);
            page?.removeAttribute("inert");
            before?.focus?.({ preventScroll: true });
            giveLineTheFocus();
        };
    }, [before]);

    const isCalling =
        !!call.ringingUntil &&
        (call.phase === "connecting" || call.phase === "connected") &&
        // A screen I share has its own note, with the button that stops it.
        call.people.every((person) => person.isMe && !person.screen);

    return createPortal(
        <Box
            ref={view}
            aria-label={fmt(words.region, { chat: call.chatName })}
            component="section"
            data-testid="huddle-full-view"
            tabIndex={-1}
            sx={{
                position: "fixed",
                insetInline: 0,
                top: "var(--app-top-inset)",
                bottom: 0,
                zIndex: FULL_VIEW_Z_INDEX,
                display: "flex",
                flexDirection: "column",
                background: g.bg.default,
                outline: "none",
                "& button:focus-visible": focusRing,
            }}
        >
            <HuddleCallHeader
                call={call}
                covered={covered}
                isSaidBelow={isCalling}
                message={message}
                now={now}
                // A phone shows and hides the panel from the row below.
                panel={isMobile ? undefined : panel.control}
            />
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    display: "flex",
                    flexDirection: isMobile ? "column" : "row",
                    gap: 1.25,
                    p: 1.5,
                }}
            >
                <Box
                    sx={{
                        flex: isMobile && panel.control.open ? "2 1 0" : 1,
                        minHeight: 0,
                        minWidth: 0,
                        display: "flex",
                        flexDirection: isMobile ? "column" : "row",
                        gap: 1.25,
                    }}
                >
                    {isCalling ? (
                        <Calling call={call} now={now} />
                    ) : (
                        <Stage call={call} isRoomy={!panel.control.open} onToggle={onToggle} />
                    )}
                </Box>
                {panel.control.open && (
                    <Box
                        sx={{
                            display: "flex",
                            flexDirection: "column",
                            minHeight: 0,
                            ...(isMobile
                                ? {
                                      flex: "3 1 0",
                                      borderTop: `1px solid ${g.border.default}`,
                                      pt: 1,
                                  }
                                : {
                                      width: "min(340px, 40%)",
                                      flexShrink: 0,
                                      borderInlineStart: `1px solid ${g.border.default}`,
                                      paddingInlineStart: 1.25,
                                  }),
                        }}
                    >
                        <HuddleSidePanel
                            app={app}
                            call={call}
                            newThing={panel.newThing}
                            open={panel.control.open}
                            shared={panel.shared}
                            tabs={panel.control.tabs}
                            unread={panel.unread}
                            onTab={panel.control.show}
                        />
                    </Box>
                )}
            </Box>
            {isMobile ? (
                <PhoneControls call={call} panel={panel.control} onToggle={onToggle} />
            ) : (
                <ComputerControls call={call} onToggle={onToggle} />
            )}
        </Box>,
        document.body
    );
};
