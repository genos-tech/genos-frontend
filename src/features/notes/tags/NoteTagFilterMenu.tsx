import SellOutlinedIcon from "@mui/icons-material/SellOutlined";
import { Dropdown, IconButton, MenuButton } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { MenuDivider, MenuRow, MenuSurface } from "../../../components/ui/MoreMenu";
import { fmt, useTranslation } from "../../../i18n";
import { NoteTagWithUsage } from "../../../types/notes";
import { NoteTagChip } from "./NoteTagChip";

/** Marks what a click on counts as "inside" the sidebar's filter (see `useNoteFilter`). */
export const NOTE_FILTER_INSIDE_ATTR = "data-note-filter-inside";

/**
 * The notes sidebar's "Filter by tag" button (MIP-3276), beside the field and "New note". The
 * tags are not listed in the sidebar: the button opens a menu with the team's tags, and a click
 * on one ticks it and leaves the menu open, so several can be picked. A note shows when it has
 * any of the ticked tags.
 */
export const NoteTagFilterMenu = ({
    tags,
    selected,
    onToggle,
    onClear,
}: {
    tags: readonly NoteTagWithUsage[];
    selected: readonly number[];
    onToggle: (tagId: number) => void;
    onClear: () => void;
}) => {
    const { t } = useTranslation();
    const active = selected.length > 0;
    const label = active
        ? fmt(t.notes.tags.filterByActive, { count: selected.length })
        : t.notes.tags.filterBy;
    return (
        <Dropdown>
            <AppTooltip title={label}>
                <MenuButton
                    aria-label={label}
                    data-note-tag-filter-button=""
                    size="sm"
                    slots={{ root: IconButton }}
                    slotProps={{
                        root: {
                            color: active ? "primary" : "neutral",
                            size: "sm",
                            sx: { flexShrink: 0 },
                            variant: active ? "soft" : "plain",
                        },
                    }}
                >
                    <SellOutlinedIcon sx={{ fontSize: 18 }} />
                </MenuButton>
            </AppTooltip>
            <MenuSurface
                {...{ [NOTE_FILTER_INSIDE_ATTR]: "" }}
                placement="bottom-end"
                sx={{ maxHeight: 320, minWidth: 180, overflowY: "auto" }}
            >
                {/* A flat list: the Joy menu clones its first and last child (see `MoreMenu`). */}
                {tags.map((tag) => (
                    <MenuRow
                        key={tag.tagId}
                        data-note-tag-toggle={tag.name}
                        selected={selected.includes(tag.tagId)}
                        keepOpen
                        onClick={() => onToggle(tag.tagId)}
                    >
                        <NoteTagChip tag={tag} />
                    </MenuRow>
                ))}
                {active && <MenuDivider key="divider" />}
                {active && (
                    <MenuRow key="clear" accent keepOpen onClick={onClear}>
                        {t.notes.tags.filterClear}
                    </MenuRow>
                )}
            </MenuSurface>
        </Dropdown>
    );
};
