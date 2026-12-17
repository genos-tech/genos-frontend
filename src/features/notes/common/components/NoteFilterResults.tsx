import { KeyboardEvent, Ref } from "react";
import { Box, List } from "@mui/joy";

import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { SectionHeader } from "../../../../components/ui/nav/SectionHeader";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { fmt, useTranslation } from "../../../../i18n";
import {
    ChatNoteMetaProps,
    MyNoteMetaProps,
    NoteTagProps,
    TaskNoteMetaProps,
} from "../../../../types/notes";
import { NoteFilterHit } from "../utils/filterNotes";
import { isNoteOpen } from "../utils/openNote";
import { NoteSidebarRowNM } from "./noteSidebarSlices";
import { RecentNoteItem } from "./RecentNoteItem";

type Meta = MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps;

/**
 * The flat list the notes sidebar shows while its filter has words (MIP-1431): one row per
 * matching note, the "where it lives" line, "No match" and "N more". Opening a row calls
 * `onOpened` (MIP-1435: the list closes); Escape on a row is `onKeyDown`'s.
 */
export const NoteFilterResults = ({
    result,
    query,
    useNM,
    activeTab,
    locate,
    tagsOf,
    listRef,
    onOpened,
    onKeyDown,
}: {
    result: { hits: NoteFilterHit<Meta>[]; total: number };
    query: string;
    useNM: NoteSidebarRowNM & Partial<Pick<NoteManagementState, "tabsApi">>;
    activeTab?: Parameters<typeof isNoteOpen>[0];
    locate: (noteType: number, note: Meta) => string | null;
    /** MIP-3276: the tags a result carries, shown on its row. */
    tagsOf?: (noteType: number, noteId: number) => readonly NoteTagProps[];
    listRef: Ref<HTMLUListElement>;
    onOpened: (viaKeyboard: boolean) => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}) => {
    const { t } = useTranslation();
    return (
        <List
            ref={listRef}
            data-testid="note-filter-results"
            size="sm"
            // `flex: none`: in the column the sidebar scrolls in, the list is as tall as its rows, so the
            // blank area under it is outside it (a tap there closes it, see `useNoteFilter`).
            sx={{ flex: "none", gap: 0.5, "--ListItem-radius": "8px" }}
            onKeyDown={onKeyDown}
        >
            <SectionHeader
                as="li"
                label={fmt(t.notes.sidebar.filterResults, { count: result.total })}
            />
            {result.hits.map(({ noteType, note }) => (
                <RecentNoteItem
                    key={`filter-${noteType}-${note.noteId}`}
                    activeTab={activeTab}
                    locate={locate}
                    note={note}
                    noteType={noteType}
                    tags={tagsOf?.(noteType, note.noteId)}
                    useNM={useNM}
                    onOpened={onOpened}
                />
            ))}
            {result.total === 0 && (
                <Box component="li" sx={{ px: 1.5 }}>
                    <EmptyState
                        data-empty="note-filter"
                        size="xs"
                        body={
                            query.trim()
                                ? fmt(t.notes.sidebar.filterNoMatch, { query: query.trim() })
                                : t.notes.tags.noMatch
                        }
                    />
                </Box>
            )}
            {result.total > result.hits.length && (
                <Box component="li" sx={{ px: 1.5 }}>
                    <EmptyState
                        size="xs"
                        body={fmt(t.notes.sidebar.filterMore, {
                            count: result.total - result.hits.length,
                        })}
                    />
                </Box>
            )}
        </List>
    );
};
