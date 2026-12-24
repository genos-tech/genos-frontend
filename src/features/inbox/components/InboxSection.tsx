import { useEffect, useRef, type ReactNode } from "react";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import InboxRoundedIcon from "@mui/icons-material/InboxRounded";
import { Box } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useNavigate } from "react-router-dom";
import { Virtuoso } from "react-virtuoso";

import { Clickable } from "../../../components/ui/Clickable";
import { DataState } from "../../../components/ui/feedback/DataState";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { useSyncFailure } from "../../../services/syncStatus";
import { focusRing, g } from "../../../theme/tokens";
import { smoothScrollBehavior } from "../../../utils/motion";
import { useInboxListPosition } from "../hooks/useInboxListPosition";
import { InboxSectionProps } from "../types/inboxTypes";
import { useUnreadItems } from "../unreadFilter";
import { InboxBubble } from "./InboxBubble";
import { CONTENT_REPORT } from "./inboxItemConfig";
import { InboxReportCard } from "./InboxReportCard";

/** The cards above the list arrive as Virtuoso's `context`, so the header keeps one identity (a
 *  new component each render would remount the cards). */
const LeadingHeader = ({ context }: { context?: ReactNode }) => <>{context}</>;
const LIST_COMPONENTS = { Header: LeadingHeader };

type InboxSectionExtendedProps = InboxSectionProps & {
    emptyTitle?: string;
    emptySubtitle?: string;
    isRequest?: boolean;
    selectedItemId?: number;
    /** Show only unread items (and those read since the list was opened). */
    unreadOnly?: boolean;
    /** Turn the filter off, from its empty state. */
    onShowAll?: () => void;
    /** Cards that sit above the list and scroll with it (the open agent questions, MIP-3286).
     *  They are not rows of the inbox, so the filters and the empty state do not touch them.
     *  Pass nothing when there are none. */
    leading?: ReactNode;
};

export const InboxSection = ({
    items: allItems,
    myself,
    setMyself,
    useCM,
    useUISM,
    socket,
    useTEM,
    itemKeyPrefix,
    emptyTitle,
    emptySubtitle,
    isRequest = false,
    selectedItemId,
    onItemChanged,
    unreadOnly = false,
    onShowAll,
    leading,
}: InboxSectionExtendedProps) => {
    const items = useUnreadItems(allItems, unreadOnly, selectedItemId);
    const { mode } = useColorScheme();
    const { t } = useTranslation(withInbox);
    const isDark = mode === "dark";
    const navigate = useNavigate();
    // A failed inbox load with nothing cached must not read as "all caught up" (MIP-1298).
    const sync = useSyncFailure("inbox");
    const basePath = isRequest ? "/workspace/inbox/requests" : "/workspace/inbox/activities";
    const resolvedEmptyTitle = emptyTitle ?? t.inbox.section.defaultEmptyTitle;
    const resolvedEmptySubtitle = emptySubtitle ?? t.inbox.section.defaultEmptySubtitle;
    // The filter hid everything there is: say so, and not that the inbox failed to load.
    const filteredOut = unreadOnly && allItems.length > 0;

    const { virtuosoRef, atTopStateChange, firstItemIndex } = useInboxListPosition(items);

    // Scroll to the selected item once per selection, not on every change of the list (a
    // card turning read would re-centre it, MIP-2543). `items` is a dependency so a deep
    // link that lands before the list has loaded still scrolls when the item arrives.
    const scrolledToRef = useRef<number | undefined>(undefined);
    useEffect(() => {
        if (!selectedItemId) {
            scrolledToRef.current = undefined;
            return;
        }
        if (scrolledToRef.current === selectedItemId || !virtuosoRef.current) return;
        const itemIndex = items.findIndex((item) => item.itemId === selectedItemId);
        if (itemIndex === -1) return;
        scrolledToRef.current = selectedItemId;
        virtuosoRef.current.scrollToIndex({
            index: itemIndex,
            align: "center",
            behavior: smoothScrollBehavior(),
        });
    }, [selectedItemId, items, virtuosoRef]);

    const selectedIndex = items.findIndex((item) => item.itemId === selectedItemId);

    const handleItemClick = (itemId: number) => {
        navigate(`${basePath}/${itemId}`);
    };

    return (
        <Box
            sx={{
                height: "100%",
                width: "100%",
                position: "relative",
                overflow: "hidden",
            }}
        >
            {items.length > 0 || leading ? (
                <Virtuoso
                    ref={virtuosoRef}
                    atBottomThreshold={128}
                    atTopStateChange={atTopStateChange}
                    atTopThreshold={64}
                    className={`custom-scrollbar-${isDark ? "dark" : "light"}`}
                    components={LIST_COMPONENTS}
                    computeItemKey={(_, item) => item.itemId}
                    context={leading}
                    data={items}
                    firstItemIndex={firstItemIndex}
                    style={{ height: "100%" }}
                    // Mount-only: a list that opens on a linked card starts there. A
                    // `scrollToIndex` before Virtuoso has measured its rows is lost.
                    initialTopMostItemIndex={
                        selectedIndex > 0 ? { index: selectedIndex, align: "center" } : 0
                    }
                    itemContent={(virtualIndex, item) => {
                        const index = virtualIndex - firstItemIndex;
                        const isSelected = selectedItemId === item.itemId;
                        return (
                            <Clickable
                                key={`${itemKeyPrefix}-${item.itemId}`}
                                sx={{
                                    // The row is a plain block that only does focus, hover
                                    // and the keyboard: the card inside it draws its own
                                    // padding and its hairline divider, so nothing floats.
                                    cursor: "pointer",
                                    borderRadius: 0,
                                    animation: "fadeSlideIn 0.3s ease-out forwards",
                                    animationDelay: `${Math.min(index * 0.05, 0.3)}s`,
                                    opacity: 0,
                                    // Entering is decoration: a reader who asked for less motion
                                    // sees the row at once.
                                    "@media (prefers-reduced-motion: reduce)": {
                                        animation: "none",
                                        opacity: 1,
                                    },
                                    transition: `background-color ${g.motion.fast} ${g.ease}`,
                                    "&:hover": { bgcolor: g.hover },
                                    "&:focus-visible": {
                                        ...focusRing,
                                        outlineOffset: "-2px",
                                    },
                                    "@keyframes fadeSlideIn": {
                                        from: {
                                            opacity: 0,
                                            transform: "translateY(8px)",
                                        },
                                        to: {
                                            opacity: 1,
                                            transform: "translateY(0)",
                                        },
                                    },
                                }}
                                onActivate={() => handleItemClick(item.itemId)}
                            >
                                {item.itemType === CONTENT_REPORT ? (
                                    <InboxReportCard
                                        allChats={useCM.allChats}
                                        inboxItem={item}
                                        myself={myself}
                                        selected={isSelected}
                                        onItemChanged={onItemChanged}
                                    />
                                ) : (
                                    <InboxBubble
                                        inboxItem={item}
                                        myself={myself}
                                        selected={isSelected}
                                        setMyself={setMyself}
                                        socket={socket}
                                        useCM={useCM}
                                        useTEM={useTEM}
                                        useUISM={useUISM}
                                        onItemChanged={onItemChanged}
                                    />
                                )}
                            </Clickable>
                        );
                    }}
                />
            ) : (
                <DataState
                    error={sync.failed && !filteredOut}
                    hasData={false}
                    loading={sync.retrying && !filteredOut}
                    skeleton={<SkeletonRows count={5} twoLines />}
                    empty={{
                        ...(unreadOnly
                            ? {
                                  action: onShowAll && {
                                      label: t.inbox.unreadFilter.showAll,
                                      onClick: onShowAll,
                                  },
                                  title: t.inbox.unreadFilter.emptyTitle,
                              }
                            : { body: resolvedEmptySubtitle, title: resolvedEmptyTitle }),
                        "data-empty": "inbox",
                        icon: isRequest ? <CheckCircleOutlineRoundedIcon /> : <InboxRoundedIcon />,
                    }}
                    errorState={{
                        "data-error": "inbox",
                        onRetry: sync.retry,
                        title: t.common.feedback.sync.inboxFailed,
                    }}
                    fill
                />
            )}
        </Box>
    );
};
