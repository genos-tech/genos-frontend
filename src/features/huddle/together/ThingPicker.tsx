import { useEffect, useState } from "react";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import { Box, Input, List, ListItem, ListItemButton, ListItemDecorator } from "@mui/joy";

import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../../i18n";
import { withHuddle } from "../../../i18n/sections/huddle";
import { g, type } from "../../../theme/tokens";
import { searchTasks } from "../../tasks/services/searchTasks";
import type { HuddleApp } from "../huddleApp";
import { huddleSession } from "../liveHuddles";
import { SharedThing, thingKey } from "./togetherApi";

const LIMIT = 8;
const SEARCH_DELAY_MS = 200;

type Row = { thing: SharedThing; title: string; code?: string | null };

const noteRows = (app: HuddleApp, query: string): Row[] => {
    const wanted = query.trim().toLocaleLowerCase();
    const seen = new Set<string>();
    const rows: Row[] = [];
    for (const note of app.notes) {
        if (rows.length >= LIMIT) break;
        if (note.noteId == null || !note.title?.toLocaleLowerCase().includes(wanted)) continue;
        const noteType = note.kind === "task" ? 2 : note.kind === "chat" ? 3 : 1;
        const thing: SharedThing = { kind: "note", id: Number(note.noteId), noteType };
        // My own, a shared and a team list can name one note.
        if (seen.has(thingKey(thing))) continue;
        seen.add(thingKey(thing));
        rows.push({ thing, title: note.title });
    }
    return rows;
};

type Props = {
    open: boolean;
    app: HuddleApp;
    onClose: () => void;
    onPick: (thing: SharedThing) => void;
};

/** Finds a task or a note to put on the call. */
export const ThingPicker = ({ open, app, onClose, onPick }: Props) => {
    const words = useTranslation(withHuddle).t.huddle.together;
    const [query, setQuery] = useState("");
    const [tasks, setTasks] = useState<Row[] | "failed" | null>(null);
    const { refreshNotes, myself } = app;

    useEffect(() => {
        if (!open) return;
        setQuery("");
        refreshNotes();
        // Once per opening: the lists that arrive are read from `app.notes`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const stop = new AbortController();
        setTasks(null);
        const timer = setTimeout(() => {
            const token = huddleSession()?.accessToken ?? null;
            searchTasks(myself, token, { q: query.trim(), limit: LIMIT }, stop.signal).then(
                ({ results }) =>
                    !stop.signal.aborted &&
                    setTasks(
                        results.map((task) => ({
                            thing: { kind: "task", id: task.taskId, projectId: task.projectId },
                            title: task.title,
                            code: task.displayId,
                        }))
                    ),
                () => !stop.signal.aborted && setTasks("failed")
            );
        }, SEARCH_DELAY_MS);
        return () => {
            clearTimeout(timer);
            stop.abort();
        };
    }, [open, query, myself]);

    const notes = open ? noteRows(app, query) : [];
    const rows = [...(Array.isArray(tasks) ? tasks : []), ...notes];
    const status =
        tasks === "failed"
            ? words.searchFailed
            : tasks !== null && rows.length === 0
              ? words.noMatches
              : "";

    return (
        <ModalFrame open={open} size="sm" title={words.pickTitle} onClose={onClose}>
            <Input
                placeholder={words.search}
                slotProps={{ input: { "aria-label": words.search } }}
                value={query}
                autoFocus
                onChange={(event) => setQuery(event.target.value)}
            />
            <Box aria-live="polite" role="status" sx={{ ...type("body-sm"), mt: 1 }}>
                <Box component="span" sx={{ color: g.text.secondary }}>
                    {status}
                </Box>
            </Box>
            <List sx={{ mt: 0.5, "--ListItem-minHeight": "44px" }}>
                {rows.map(({ thing, title, code }) => (
                    <ListItem key={thingKey(thing)}>
                        <ListItemButton
                            sx={{ borderRadius: g.radius.sm }}
                            onClick={() => onPick(thing)}
                        >
                            <ListItemDecorator>
                                {thing.kind === "task" ? (
                                    <CheckBoxOutlinedIcon titleAccess={words.task} />
                                ) : (
                                    <DescriptionOutlinedIcon titleAccess={words.note} />
                                )}
                            </ListItemDecorator>
                            <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                                {code && (
                                    <Box
                                        component="bdi"
                                        sx={{ color: g.text.secondary, marginInlineEnd: "6px" }}
                                    >
                                        {code}
                                    </Box>
                                )}
                                <bdi>{title || words.untitled}</bdi>
                            </Box>
                        </ListItemButton>
                    </ListItem>
                ))}
            </List>
        </ModalFrame>
    );
};
