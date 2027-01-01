import { KeyboardEvent, Ref } from "react";
import { Box, List } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { EmptyState } from "../../../../components/ui/feedback/EmptyState";
import { SectionHeader } from "../../../../components/ui/nav/SectionHeader";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { fmt, useTranslation } from "../../../../i18n";
import {
    ChatNoteMetaProps,
    MyNoteMetaProps,
    NoteTagWithUsage,
    TaskNoteMetaProps,
} from "../../../../types/notes";
import { NoteTagChip } from "../../tags/NoteTagChip";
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
    listRef,
    onOpened,
    onKeyDown,
    tags = [],
    onRemoveTag,
    onClearTags,
}: {
    result: { hits: NoteFilterHit<Meta>[]; total: number };
    query: string;
    useNM: NoteSidebarRowNM & Partial<Pick<NoteManagementState, "tabsApi">>;
    activeTab?: Parameters<typeof isNoteOpen>[0];
    locate: (noteType: number, note: Meta) => string | null;
    listRef: Ref<HTMLUListElement>;
    onOpened: (viaKeyboard: boolean) => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    /** The tags the filter is on (MIP-3303): shown as removable chips under the count. */
    tags?: readonly NoteTagWithUsage[];
    onRemoveTag?: (tagId: number) => void;
    onClearTags?: () => void;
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
            {tags.length > 0 && (
                <Box component="li" sx={{ px: 1.5 }}>
                    <AppTooltip size="sm" title={t.notes.tags.filterAnyHint}>
                        <Box
                            data-note-filter-tags=""
                            sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, minWidth: 0 }}
                        >
                            {tags.map((tag) => (
                                <NoteTagChip
                                    key={tag.tagId}
                                    tag={tag}
                                    removeLabel={fmt(t.notes.tags.filterRemoveTag, {
                                        name: tag.name,
                                    })}
                                    onRemove={() => onRemoveTag?.(tag.tagId)}
                                />
                            ))}
                        </Box>
                    </AppTooltip>
                </Box>
            )}
            {result.hits.map(({ noteType, note }) => (
                <RecentNoteItem
                    key={`filter-${noteType}-${note.noteId}`}
                    activeTab={activeTab}
                    locate={locate}
                    note={note}
                    noteType={noteType}
                    useNM={useNM}
                    inUl
                    onOpened={onOpened}
                />
            ))}
            {result.total === 0 && (
                <Box component="li" sx={{ px: 1.5 }}>
                    <EmptyState
                        data-empty="note-filter"
                        size="xs"
                        action={
                            !query.trim() && tags.length > 0 && onClearTags
                                ? { label: t.notes.tags.filterClear, onClick: onClearTags }
                                : undefined
                        }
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
