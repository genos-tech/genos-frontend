/**
 * Who is in the call, and who of the chat is not and can be rung into it (MIP-3965). It brings no
 * heading and no frame: whatever holds it (a panel, a tab) does.
 */
import { useContext, useEffect, useState } from "react";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import { Box, Button } from "@mui/joy";

import { AvatarContext, useResolvedUserName } from "../../components/ui/avatars/AvatarContext";
import { fmt, useTranslation } from "../../i18n";
import { compareText } from "../../i18n/collate";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g, type } from "../../theme/tokens";
import { fetchRingable, requestRing } from "./huddleApi";
import { HuddleFace } from "./HuddleFace";
import { huddleSession, useLiveHuddle } from "./liveHuddles";
import { RING_MS } from "./ringing";
import type { Call, CallPerson } from "./types";

const row = { display: "flex", alignItems: "center", gap: 1.25, minHeight: 44 } as const;

const nameStyle = {
    ...type("body-sm"),
    flex: 1,
    minWidth: 0,
    color: g.text.primary,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
} as const;

const heading = { ...type("body-xs"), fontWeight: 600, color: g.text.secondary, mb: 0.5 } as const;

const list = { listStyle: "none", m: 0, p: 0 } as const;

const Here = ({ person }: { person: CallPerson }) => {
    const { people } = useTranslation(withHuddle).t.huddle;
    const resolved = useResolvedUserName(person.userId, people.someone);
    const name = person.isMe ? people.you : resolved;
    const Mic = person.micOn ? MicRoundedIcon : MicOffRoundedIcon;
    return (
        <Box component="li" sx={row}>
            <HuddleFace size="sm" speaking={person.speaking} userId={person.userId} />
            <Box sx={nameStyle}>
                <bdi>{name}</bdi>
            </Box>
            <Mic
                aria-hidden={person.micOn}
                aria-label={person.micOn ? undefined : fmt(people.muted, { name })}
                role={person.micOn ? undefined : "img"}
                sx={{ fontSize: 18, color: person.micOn ? g.text.tertiary : g.danger.text }}
            />
        </Box>
    );
};

type AwayProps = { userId: string; onRing: (userId: string) => Promise<boolean> };

/** A member who is not in the call, with "Ring". */
const Away = ({ userId, onRing }: AwayProps) => {
    const words = useTranslation(withHuddle).t.huddle;
    const name = useResolvedUserName(userId, words.people.someone);
    const [ringing, setRinging] = useState(false);

    // The server rings a person once in this long, so the button waits as long.
    useEffect(() => {
        if (!ringing) return undefined;
        const timer = setTimeout(() => setRinging(false), RING_MS);
        return () => clearTimeout(timer);
    }, [ringing]);

    const ring = () => {
        setRinging(true);
        void onRing(userId).then((rang) => {
            if (!rang) setRinging(false);
        });
    };

    return (
        <Box component="li" sx={row}>
            <HuddleFace size="sm" speaking={false} userId={userId} />
            <Box sx={nameStyle}>
                <bdi>{name}</bdi>
            </Box>
            <Button
                aria-label={fmt(words.invite.ringName, { name })}
                disabled={ringing}
                size="sm"
                variant={ringing ? "plain" : "soft"}
                sx={{
                    flexShrink: 0,
                    "&:focus-visible": focusRing,
                    "@media (pointer: coarse)": { minHeight: 44 },
                }}
                onClick={ring}
            >
                {ringing ? words.invite.ringing : words.invite.ring}
            </Button>
        </Box>
    );
};

export const HuddlePeople = ({ call }: { call: Call }) => {
    const { t, locale } = useTranslation(withHuddle);
    const words = t.huddle;
    const profiles = useContext(AvatarContext)?.teamMemberProfiles;
    const token = huddleSession()?.accessToken ?? null;
    const live = useLiveHuddle(call.channelId);
    // Changes when somebody comes or goes, as this page or the server knows it.
    const who = [...call.people, ...(live?.participants ?? [])]
        .map((person) => person.id)
        .sort()
        .join();
    const [ids, setIds] = useState<string[] | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [problem, setProblem] = useState("");
    const [tries, setTries] = useState(0);

    useEffect(() => {
        let stale = false;
        fetchRingable(token, call.huddleId)
            .then((found) => {
                if (stale) return;
                setIds(found);
                setLoadFailed(false);
            })
            .catch(() => {
                if (!stale) setLoadFailed(true);
            });
        return () => {
            stale = true;
        };
    }, [token, call.huddleId, who, tries]);

    const ring = async (userId: string): Promise<boolean> => {
        setProblem("");
        try {
            await requestRing(token, call.huddleId, userId);
            return true;
        } catch (error) {
            const status = (error as { response?: { status?: number } })?.response?.status;
            setProblem(status === 429 ? words.invite.tooMany : words.invite.ringFailed);
            return false;
        }
    };

    const here = new Set(call.people.map((person) => person.userId));
    const nameOf = (userId: string) => profiles?.[userId]?.userName ?? "";
    const away = (ids ?? [])
        .filter((userId) => !here.has(userId))
        .sort((a, b) => compareText(nameOf(a), nameOf(b), { locale }));

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <Box>
                <Box sx={heading} aria-hidden>
                    {words.invite.inCall}
                </Box>
                <Box aria-label={words.invite.inCall} component="ul" sx={list}>
                    {call.people.map((person) => (
                        <Here key={person.id} person={person} />
                    ))}
                </Box>
            </Box>
            <Box>
                <Box sx={heading} aria-hidden>
                    {words.invite.notHere}
                </Box>
                {problem && (
                    <Box role="alert" sx={{ ...type("body-xs"), color: g.danger.text, mb: 0.5 }}>
                        {problem}
                    </Box>
                )}
                {loadFailed && (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                        <Box role="alert" sx={{ ...type("body-sm"), color: g.danger.text }}>
                            {words.invite.loadFailed}
                        </Box>
                        <Button
                            size="sm"
                            sx={{ alignSelf: "flex-start" }}
                            variant="outlined"
                            onClick={() => setTries((n) => n + 1)}
                        >
                            {words.invite.tryAgain}
                        </Button>
                    </Box>
                )}
                {!loadFailed && ids !== null && away.length === 0 && (
                    <Box sx={{ ...type("body-sm"), color: g.text.secondary }}>
                        {words.invite.everyoneHere}
                    </Box>
                )}
                {away.length > 0 && (
                    <Box aria-label={words.invite.notHere} component="ul" sx={list}>
                        {away.map((userId) => (
                            <Away key={userId} userId={userId} onRing={ring} />
                        ))}
                    </Box>
                )}
            </Box>
        </Box>
    );
};
