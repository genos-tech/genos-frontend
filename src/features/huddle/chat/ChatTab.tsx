import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box, Button } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { withHuddle } from "../../../i18n/sections/huddle";
import { channelService } from "../../../services/channel/channelService";
import { g, type } from "../../../theme/tokens";
import { ChannelKind, isInMainTimeline } from "../../../types/channel";
import { isV3Uuid } from "../../../utils/legacyId";
import { useChannel } from "../../channel/hooks/useChannel";
import { useFoldedPeople } from "../../safety/fold/useFoldedPeople";
import type { HuddleApp } from "../huddleApp";
import { huddleSession } from "../liveHuddles";
import { ChatComposer } from "./ChatComposer";
import { ChatRow } from "./ChatRow";
import { firstUnread, readUpTo } from "./reading";

/** Older ones are read in the chat itself. */
const SHOWN = 100;
/** As near the end as this counts as at the end. */
const END_PX = 40;

type Props = { channelId: string; chatName: string; app: HuddleApp };

/** The messages of the call's chat, and the box to send (MIP-3960). Nothing of its own is stored. */
export const ChatTab = ({ channelId, chatName, app }: Props) => {
    const words = useTranslation(withHuddle).t.huddle.chat;
    const { channel, messages, threadReplies, loadFailed, reload, reloading, isLoading } =
        useChannel(channelId);
    const isFolded = useFoldedPeople();
    const myId = huddleSession()?.userId ?? null;
    const isProject = channel?.kind === ChannelKind.PM;

    // What the chat's own main timeline shows.
    const rows = useMemo(() => {
        const sent = threadReplies.filter(isInMainTimeline);
        const all = sent.length ? [...messages, ...sent] : [...messages];
        return (
            all
                .filter(
                    (m) =>
                        !m.deletedAt &&
                        // A project chat shows task cards only, as the chat itself does.
                        (!isProject ||
                            m.taskId != null ||
                            m.metadata?.taskId != null ||
                            m.metadata?.ruleMove != null)
                )
                // Times in one form sort as text.
                .sort((a, b) => (a.tsSent < b.tsSent ? -1 : a.tsSent > b.tsSent ? 1 : 0))
                .slice(-SHOWN)
        );
    }, [messages, threadReplies, isProject]);

    // The history is in. Before that, a kept tail would look like all there is.
    const [synced, setSynced] = useState(false);
    useEffect(() => {
        let isOver = false;
        // A call goes on over a team switch: the chat may not be one of this team's.
        void channelService.subscribeChannel(channelId)?.catch(() => {});
        channelService.syncChannel(channelId).then(
            () => !isOver && setSynced(true),
            () => {}
        );
        return () => {
            isOver = true;
        };
    }, [channelId]);

    const list = useRef<HTMLUListElement>(null);
    const shown = useRef(new Set<string>());
    // Where the unread ones began when the chat was opened here.
    const from = useRef<number | null>(null);
    const marked = useRef<string | null>(null);
    const atEnd = useRef(true);
    const seenLast = useRef<string | undefined>(undefined);
    const [below, setBelow] = useState(false);
    const rowsRef = useRef(rows);
    rowsRef.current = rows;

    /** Notes which messages are on the screen to their end, and moves the read mark that far. */
    const look = useCallback(() => {
        const box = list.current;
        if (!box || document.visibilityState !== "visible") return;
        const view = box.getBoundingClientRect();
        if (view.height <= 0) return;
        for (const row of box.querySelectorAll<HTMLElement>("[data-row]")) {
            const { bottom } = row.getBoundingClientRect();
            if (bottom > view.top && bottom <= view.bottom + 1) {
                shown.current.add(row.dataset.row as string);
            }
        }
        atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < END_PX;
        if (atEnd.current) setBelow(false);
        if (from.current === null) return;
        const mark = readUpTo(rowsRef.current, from.current, shown.current, myId, isV3Uuid);
        if (!mark || mark === marked.current) return;
        marked.current = mark;
        void channelService.markRead(channelId, mark).catch(() => {});
    }, [channelId, myId]);

    const toEnd = () => {
        const box = list.current;
        if (box) box.scrollTop = box.scrollHeight;
        look();
    };

    const lastId = rows[rows.length - 1]?.id;
    useLayoutEffect(() => {
        const box = list.current;
        if (!box || !lastId) return;
        if (from.current === null) {
            // A chat that is not one of this team's says nothing about what is unread: it is
            // shown, and its mark is left alone.
            if (!synced || !channel) {
                box.scrollTop = box.scrollHeight;
                return;
            }
            const cursor = channelService.getSnapshot().cursorsByChannel.get(channelId);
            const start = firstUnread(
                rowsRef.current,
                cursor?.lastReadMessageId,
                channel.unreadCount,
                (row) => row.sender?.userId !== myId && !isFolded(row.sender?.userId)
            );
            from.current = start;
            marked.current = cursor?.lastReadMessageId ?? null;
            // Open at the first unread one, so that reading down takes the mark along.
            const first = box.querySelectorAll<HTMLElement>("[data-row]")[Math.max(0, start)];
            if (first) {
                box.scrollTop +=
                    first.getBoundingClientRect().top - box.getBoundingClientRect().top;
            } else box.scrollTop = box.scrollHeight;
        } else if (atEnd.current) box.scrollTop = box.scrollHeight;
        else if (seenLast.current !== lastId) setBelow(true);
        seenLast.current = lastId;
        look();
    }, [rows, lastId, synced, channel, channelId, myId, isFolded, look]);

    useEffect(() => {
        document.addEventListener("visibilitychange", look);
        const box = list.current;
        // The keyboard, a turned phone or a resized window show more or less.
        const sizes = box ? new ResizeObserver(look) : null;
        if (box) sizes?.observe(box);
        return () => {
            document.removeEventListener("visibilitychange", look);
            sizes?.disconnect();
        };
    }, [look]);

    const note = (text: string) => (
        <Box component="li" sx={{ ...type("body-sm"), color: g.text.secondary, p: 1 }}>
            {text}
        </Box>
    );

    return (
        <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 1 }}>
            <Box
                ref={list}
                aria-label={words.messages}
                component="ul"
                role="log"
                tabIndex={0}
                sx={{
                    listStyle: "none",
                    m: 0,
                    p: 0,
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    display: "flex",
                    flexDirection: "column",
                    gap: 0.75,
                    "&:focus-visible": { outline: `2px solid ${g.accent.solid}` },
                }}
                onScroll={look}
            >
                {rows.map((message) => (
                    <ChatRow
                        key={message.id}
                        app={app}
                        folded={isFolded(message.sender?.userId, message.fromBlocked)}
                        message={message}
                        projectId={channel?.projectId ?? null}
                    />
                ))}
                {rows.length === 0 &&
                    !loadFailed &&
                    note(isLoading || reloading ? words.loading : words.noMessages)}
                {loadFailed && (
                    <Box component="li" sx={{ ...type("body-sm"), color: g.text.secondary, p: 1 }}>
                        {words.loadFailed}{" "}
                        <Button loading={reloading} size="sm" variant="outlined" onClick={reload}>
                            {words.retry}
                        </Button>
                    </Box>
                )}
            </Box>
            {below && (
                <Button color="neutral" size="sm" variant="soft" onClick={toEnd}>
                    {words.newer}
                </Button>
            )}
            {isProject ? (
                <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>{words.projectChat}</Box>
            ) : (
                <ChatComposer
                    channelId={channelId}
                    chatName={chatName}
                    onSent={() => {
                        atEnd.current = true;
                        toEnd();
                    }}
                />
            )}
        </Box>
    );
};
