import { useEffect, useRef, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import PresentToAllRoundedIcon from "@mui/icons-material/PresentToAllRounded";
import { Box, Button, IconButton } from "@mui/joy";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";

import { useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g, type } from "../../theme/tokens";
import { patchCall } from "./callStore";
import { Control, DeviceControls, LeaveControl } from "./HuddleControls";
import { HuddleFace } from "./HuddleFace";
import { HuddlePeople } from "./HuddlePeople";
import type { Call, CallPerson, DeviceName, Picture } from "./types";

/** Over the page and a phone's tab bar, under dialogs and menus (1300). */
const FULL_VIEW_Z_INDEX = 1290;

type VideoProps = {
    picture: Picture;
    fit: "cover" | "contain";
    /** My own camera, as in a mirror: the others see it the right way round. */
    mirrored?: boolean;
};

const Video = ({ picture, fit, mirrored }: VideoProps) => {
    const ref = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        picture.attach(element);
        return () => {
            picture.detach(element);
        };
    }, [picture]);
    // Muted: the sound comes from its own track.
    return (
        <video
            ref={ref}
            style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: fit,
                transform: mirrored ? "scaleX(-1)" : undefined,
            }}
            aria-hidden
            autoPlay
            muted
            playsInline
        />
    );
};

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
    const { people } = useTranslation(withHuddle).t.huddle;
    const name = useName(person);
    return (
        <Box
            component="li"
            aria-label={
                person.speaking
                    ? fmt(people.speaking, { name })
                    : person.micOn
                      ? name
                      : fmt(people.muted, { name })
            }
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

const columnsFor = (count: number, isMobile: boolean): number => {
    if (isMobile) return count <= 2 ? 1 : 2;
    if (count <= 1) return 1;
    if (count <= 4) return 2;
    if (count <= 9) return 3;
    return count <= 16 ? 4 : 5;
};

type Props = { call: Call; onToggle: (device: DeviceName) => void };

/** Everybody's picture, a shared screen large, and the controls (MIP-3532). */
export const HuddleFullView = ({ call, onToggle }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const isMobile = useIsMobile();
    const view = useRef<HTMLDivElement>(null);
    const { pathname } = useLocation();
    const openedAt = useRef(pathname);
    const [showPeople, setShowPeople] = useState(false);

    // A link followed from a toast or a shortcut: the person wants to see that page.
    useEffect(() => {
        if (pathname !== openedAt.current) patchCall({ fullView: false });
    }, [pathname]);

    useEffect(() => {
        const page = document.querySelector<HTMLElement>(".main-container");
        const before = document.activeElement as HTMLElement | null;
        page?.setAttribute("inert", "");
        view.current?.focus({ preventScroll: true });
        const onKey = (event: KeyboardEvent) => {
            // A dialog or menu on top keeps its own Escape.
            const isMine =
                event.target === document.body || view.current?.contains(event.target as Node);
            if (event.key !== "Escape" || event.defaultPrevented || !isMine) return;
            event.preventDefault();
            event.stopPropagation();
            patchCall({ fullView: false });
        };
        window.addEventListener("keydown", onKey, true);
        return () => {
            window.removeEventListener("keydown", onKey, true);
            page?.removeAttribute("inert");
            before?.focus?.({ preventScroll: true });
        };
    }, []);

    // Others first, me last, in the order they came: a grid that moved with every word would be
    // unreadable.
    const people = [...call.people].sort((a, b) => Number(a.isMe) - Number(b.isMe));
    // Somebody else's screen before my own, which I see anyway.
    const sharing = people.find((person) => person.screen);
    const count = people.length;
    const columns = columnsFor(count, isMobile);

    const tiles = (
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
                      }),
            }}
        >
            {people.map((person) => (
                <Tile key={person.id} person={person} small={Boolean(sharing) || count > 9} />
            ))}
        </Box>
    );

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
                {sharing && <SharedScreen person={sharing} onStop={() => onToggle("screen")} />}
                {tiles}
                {showPeople && (
                    <Box
                        aria-label={words.invite.title}
                        component="aside"
                        sx={{
                            ...tile,
                            display: "flex",
                            flexDirection: "column",
                            placeItems: "stretch",
                            flexShrink: 0,
                            ...(isMobile ? { height: "55%" } : { width: 300 }),
                        }}
                    >
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, p: 1.25 }}>
                            <Box sx={{ ...type("title-sm"), flex: 1, color: g.text.primary }}>
                                {words.invite.title}
                            </Box>
                            <IconButton
                                aria-label={words.invite.close}
                                size="sm"
                                variant="plain"
                                sx={{
                                    "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 },
                                }}
                                onClick={() => setShowPeople(false)}
                            >
                                <CloseRoundedIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                        </Box>
                        <Box
                            sx={{
                                flex: 1,
                                minHeight: 0,
                                overflow: "auto",
                                overscrollBehavior: "contain",
                                px: 1.25,
                                pb: 1.25,
                            }}
                        >
                            <HuddlePeople call={call} />
                        </Box>
                    </Box>
                )}
            </Box>
            <Box
                sx={{
                    display: "flex",
                    justifyContent: "center",
                    gap: 1.25,
                    pt: 1.25,
                    pb: "calc(10px + env(safe-area-inset-bottom, 0px))",
                    borderTop: `1px solid ${g.border.default}`,
                    background: g.surface.default,
                }}
            >
                <DeviceControls call={call} round onToggle={onToggle} />
                <Control
                    icon={<GroupRoundedIcon />}
                    label={words.invite.title}
                    look={showPeople ? "on" : "plain"}
                    round
                    onClick={() => setShowPeople((open) => !open)}
                />
                <LeaveControl round />
            </Box>
        </Box>,
        document.body
    );
};
