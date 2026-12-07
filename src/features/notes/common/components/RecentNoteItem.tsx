import { memo, MouseEvent, PointerEvent, useState } from "react";
import { Box, Typography } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { NavItem } from "../../../../components/ui/nav/NavItem";
import { NAV_HIDE_ON_ACTIONS_CLASS } from "../../../../components/ui/nav/navStyles";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { useTranslation } from "../../../../i18n";
import { g } from "../../../../theme/tokens";
import { ChatNoteMetaProps, MyNoteMetaProps, TaskNoteMetaProps } from "../../../../types/notes";
import { extractYYYYMMDDHHMM } from "../../../../utils/dateUtils";
import { useActiveNoteTab } from "../context/ActiveNoteTabContext";
import { useNoteUnread } from "../context/noteUnreadState";
import { isHtmlNote } from "../utils/htmlNote";
import { isNoteOpen } from "../utils/openNote";
import { HtmlNoteChipFor } from "./HtmlNoteChip";
import { NoteFavoriteStar } from "./NoteFavoriteStar";
import { NoteKindIcon, NoteOriginIcon } from "./noteOrigin";
import { NoteSidebarRowNM } from "./noteSidebarSlices";
import { NoteUnreadDot } from "./NoteUnreadDot";

interface RecentNoteItemProps {
    note: MyNoteMetaProps | TaskNoteMetaProps | ChatNoteMetaProps;
    noteType: number;
    useNM: NoteSidebarRowNM & Partial<Pick<NoteManagementState, "tabsApi">>;
    /** The open tab, passed in so a memoized row sees it change (MIP-2379). */
    activeTab?: Parameters<typeof isNoteOpen>[0];
    /** When the note was opened (the row's own clock, `tsOpenedAt`). */
    openedAt?: string | null;
    /** "Where it lives" for this note (see `noteLocation`); omitted: no second line. */
    locate?: (noteType: number, note: RecentNoteItemProps["note"]) => string | null;
    /**
     * Called when the row is opened (MIP-1435: the filter results close). `viaKeyboard` is true
     * when the click came from the keyboard (Enter), which has no pointer: `detail` is 0.
     */
    onOpened?: (viaKeyboard: boolean) => void;
}

/**
 * Below this row width an HTML note's title cannot sit beside the chip and the time (at a 1024px
 * window the row is 199px and the title got 8px, MIP-3012): the chip moves to the second line and
 * the time is left to the title's tooltip. Other rows are the same at every width.
 */
const NARROW_ROW_MAX = 279;
const NARROW_ROW = `@container (max-width: ${NARROW_ROW_MAX}px)`;

/**
 * An HTML note's title: the whole of it, and in a narrow row when it was opened, as a tooltip.
 * Measured when a pointer arrives, because the sidebar's width changes under the row.
 */
const HtmlRowTitle = ({ title, opened }: { title: string; opened: string }) => {
    const [hint, setHint] = useState<{ title: boolean; opened: boolean }>({
        title: false,
        opened: false,
    });
    const measure = (event: PointerEvent<HTMLElement>) => {
        const el = event.currentTarget;
        const row = el.closest("li");
        setHint({
            title: el.scrollWidth > el.clientWidth,
            opened: !!opened && !!row && row.clientWidth <= NARROW_ROW_MAX,
        });
    };
    return (
        <AppTooltip
            maxWidth={320}
            placement="bottom-start"
            title={
                hint.title || hint.opened ? (
                    <>
                        {/* Always with the title: while open, the tooltip names this span. */}
                        <Box>{title}</Box>
                        {hint.opened && <Box>{opened}</Box>}
                    </>
                ) : (
                    ""
                )
            }
        >
            <Box
                component="span"
                sx={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}
                onPointerEnter={measure}
            >
                {title}
            </Box>
        </AppTooltip>
    );
};

/**
 * One row of Recents: the note's origin icon, its title, where it lives, and when it was
 * opened (MIP-1429). Recents mixes every kind of note in one list, so the icon and the second
 * line are what tell two notes with the same title apart.
 */
function RecentNoteItemComponent({
    note,
    noteType,
    useNM,
    activeTab,
    openedAt,
    locate,
    onOpened,
}: RecentNoteItemProps) {
    const { t } = useTranslation();
    const { isUnread, markRead } = useNoteUnread();
    const hasUnread = isUnread(noteType, note.noteId);

    const contextTab = useActiveNoteTab();
    const isSelected = isNoteOpen(
        activeTab ?? contextTab ?? useNM.tabsApi?.activeTab,
        noteType,
        note.noteId
    );

    const handleClick = (event: MouseEvent<HTMLElement>) => {
        useNM.setCurrentNoteType(noteType);
        localStorage.setItem("lastOpenNoteType", String(noteType));
        // loadNote internally calls recordNoteOpen on success, which in
        // turn promotes this row to the top of the recents list — so we
        // don't need to call recordNoteOpen ourselves here.
        useNM.loadNote(noteType, note.noteId, -1);
        if (hasUnread) markRead(noteType, note.noteId);
        onOpened?.(event.detail === 0);
    };

    const subLabel = locate?.(noteType, note) ?? null;
    const opened = openedAt ? extractYYYYMMDDHHMM(openedAt) : "";
    const isHtml = isHtmlNote(note);
    const title = note.title || t.notes.defaults.untitled;
    // The chip has a second line to move to only when the row has one.
    const chipMoves = isHtml && !!subLabel;

    return (
        <NavItem
            // The star takes the time's place while the row is hovered or focused, so the row
            // is the same width either way (MIP-1430). A lit star stays beside the time.
            actions={<NoteFavoriteStar noteId={note.noteId} noteType={noteType} useNM={useNM} />}
            // An HTML page wears the page icon in this slot (MIP-2215); the second line still says
            // where it lives, which is what the origin icon was for.
            icon={isHtml ? <NoteKindIcon note={note} /> : <NoteOriginIcon noteType={noteType} />}
            label={isHtml ? <HtmlRowTitle opened={opened} title={title} /> : title}
            lines={subLabel ? 2 : 1}
            selected={isSelected}
            unread={hasUnread}
            secondary={
                chipMoves ? (
                    <Box component="span" sx={{ display: "flex", alignItems: "center" }}>
                        <Box
                            component="span"
                            data-chip-slot="second-line"
                            sx={{
                                display: "none",
                                flexShrink: 0,
                                marginInlineEnd: 0.5,
                                [NARROW_ROW]: { display: "inline-flex" },
                            }}
                        >
                            <HtmlNoteChipFor note={note} />
                        </Box>
                        <Box
                            component="span"
                            sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
                        >
                            {subLabel}
                        </Box>
                    </Box>
                ) : (
                    subLabel
                )
            }
            // An empty trailing slot would still cost the title the row's gap.
            sx={
                isHtml
                    ? {
                          containerType: "inline-size",
                          ...(chipMoves &&
                              !hasUnread && {
                                  [NARROW_ROW]: { "& .NavItem-trailing": { display: "none" } },
                              }),
                      }
                    : undefined
            }
            trailing={
                opened || hasUnread || isHtml ? (
                    <>
                        {isHtml && (
                            <Box
                                data-chip-slot="title-line"
                                sx={{
                                    display: "inline-flex",
                                    mr: opened || hasUnread ? 0.75 : 0,
                                    // Narrow: the chip leaves, or, staying, loses the gap to the hidden time.
                                    [NARROW_ROW]: chipMoves
                                        ? { display: "none" }
                                        : { mr: hasUnread ? 0.75 : 0 },
                                }}
                            >
                                <HtmlNoteChipFor note={note} />
                            </Box>
                        )}
                        {opened && (
                            <Typography
                                className={NAV_HIDE_ON_ACTIONS_CLASS}
                                level="body-xs"
                                sx={{
                                    color: g.text.tertiary,
                                    whiteSpace: "nowrap",
                                    fontVariantNumeric: "tabular-nums",
                                    mr: hasUnread ? 0.75 : 0,
                                    ...(isHtml && { [NARROW_ROW]: { display: "none" } }),
                                }}
                            >
                                {opened}
                            </Typography>
                        )}
                        {hasUnread && <NoteUnreadDot />}
                    </>
                ) : undefined
            }
            actionsInPlace
            onClick={handleClick}
        />
    );
}

export const RecentNoteItem = memo(RecentNoteItemComponent);
