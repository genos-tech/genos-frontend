import { useEffect, useRef } from "react";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import { Box, Button, IconButton } from "@mui/joy";

import { useNoteModalHostZIndex } from "../../components/modals/noteModalHostZIndex";
import { AppTooltip } from "../../components/ui/AppTooltip";
import { AvatarGroup } from "../../components/ui/avatars/BaseAvatar";
import { UserAvatar } from "../../components/ui/avatars/UserAvatar";
import { fmt, useTranslation } from "../../i18n";
import { focusRing, g, type } from "../../theme/tokens";
import { useIsChatArchived } from "../archive/archiveState";
import { useCallState } from "./callStore";
import { joinHuddle } from "./huddle";
import { huddleSession, useHuddlesOn, useLiveHuddle } from "./liveHuddles";

const MAX_FACES = 3;

type Props = {
    chat: { chatId: string; project?: { projectId?: number | null } | null };
    /** Shown in the line at the top while the call runs, also from another team. */
    chatName: string;
    /** The chat with myself has no huddles. */
    isSelfChat: boolean;
    /** A phone header: no faces beside "Join". */
    compact?: boolean;
};

/**
 * The headset in a chat's header (MIP-3532): start a huddle, join the one that runs, or open the
 * call window of the one I am in. Everybody in the chat gets it, people with a View only share too.
 * Nothing at all while huddles are off, and for a demo visitor.
 */
export const HuddleButton = (props: Props) => {
    const on = useHuddlesOn();
    const isPreview = useNoteModalHostZIndex() != null;
    const isArchived = useIsChatArchived(props.chat);
    if (!on || props.isSelfChat || isPreview || isArchived || !props.chat.chatId) return null;
    return <Headset {...props} />;
};

const Headset = ({ chat, chatName, compact }: Props) => {
    const { t } = useTranslation();
    const words = t.chat.huddle;
    const channelId = chat.chatId;
    const live = useLiveHuddle(channelId);
    const isMine = useCallState(
        (s) => s.call?.channelId === channelId && s.call.phase !== "moved"
    );
    const isJoining = useCallState((s) => s.joining === channelId);
    const refusedAt = useCallState((s) => (s.full?.channelId === channelId ? s.full : null));
    const open = () => void joinHuddle(channelId, chatName);
    // The window before the huddle gives focus back here when it is closed. It cannot by itself:
    // the button was disabled while the window was on its way.
    const button = useRef<HTMLButtonElement>(null);
    const isChecking = useCallState((s) => s.preview?.channelId === channelId);
    const wasChecking = useRef(false);
    useEffect(() => {
        if (wasChecking.current && !isChecking) button.current?.focus();
        wasChecking.current = isChecking;
    }, [isChecking]);
    const people = live?.participants ?? [];
    const max = live?.maxParticipants ?? refusedAt?.maxParticipants;

    if (isMine) {
        return (
            <AppTooltip size="sm" title={words.openCall}>
                <IconButton
                    aria-label={words.openCall}
                    color="primary"
                    data-huddle-headset={channelId}
                    size="sm"
                    variant="soft"
                    onClick={open}
                >
                    <HeadsetMicRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
            </AppTooltip>
        );
    }

    if (people.length === 0) {
        return (
            <AppTooltip size="sm" title={words.start}>
                <IconButton
                    ref={button}
                    aria-label={words.start}
                    data-huddle-headset={channelId}
                    loading={isJoining}
                    size="sm"
                    variant="plain"
                    onClick={open}
                >
                    <HeadsetMicRoundedIcon sx={{ fontSize: 18, color: g.accent.text }} />
                </IconButton>
            </AppTooltip>
        );
    }

    // In place of "Join". It goes by itself when somebody leaves. My own place on another device is
    // not in the way: I would only move it here.
    const others = people.filter((person) => person.userId !== huddleSession()?.userId);
    if (max !== undefined && others.length >= max) {
        return (
            <Box
                role="status"
                sx={{
                    ...type("body-xs"),
                    px: 1,
                    py: 0.5,
                    maxWidth: compact ? 120 : undefined,
                    borderRadius: g.radius.sm,
                    background: g.warning.subtle,
                    color: g.text.primary,
                }}
            >
                {fmt(words.full, { count: max })}
            </Box>
        );
    }

    return (
        <Button
            ref={button}
            aria-label={fmt(words.joinAria, { count: people.length })}
            data-huddle-headset={channelId}
            loading={isJoining}
            size="sm"
            startDecorator={<HeadsetMicRoundedIcon sx={{ fontSize: 18 }} />}
            endDecorator={
                compact ? undefined : (
                    <AvatarGroup sx={{ "--AvatarGroup-gap": "-6px", ml: 0.5 }}>
                        {people.slice(0, MAX_FACES).map((person) => (
                            <UserAvatar
                                key={person.id}
                                clickable={false}
                                showPulseDot={false}
                                size="xs"
                                userId={person.userId}
                            />
                        ))}
                    </AvatarGroup>
                )
            }
            sx={{
                flexShrink: 0,
                marginInlineStart: compact ? 0.5 : 0,
                background: g.success.solid,
                color: g.success.solidFg,
                "&:hover, &:active": { background: g.success.solid, filter: "brightness(0.94)" },
                "&:focus-visible": focusRing,
                "@media (pointer: coarse)": { minHeight: 44 },
            }}
            onClick={open}
        >
            {words.join}
        </Button>
    );
};
