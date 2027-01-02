import { ReactNode, useEffect, useMemo, useRef } from "react";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import { Box, Dropdown, MenuButton, Stack, Typography } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { MenuRow, MenuSurface } from "../../../../components/ui/menu/MenuParts";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { useTranslation } from "../../../../i18n";
import { collapseCrumbs, DEFAULT_VISIBLE_TAIL } from "../utils/collapseCrumbs";

export interface BreadcrumbNode {
    noteId: number;
    title: string;
}

export interface ContextCrumb {
    /** Stable React key + identity, e.g. "folder-3" / "proj-12" / "chan-7". */
    key: string;
    /** Display text — truncated in the chip, full in the tooltip. */
    label: string;
    /** Leading glyph; NoteBreadcrumbs applies the size/tint so callers
     *  pass the bare icon element (e.g. `<FolderRoundedIcon />`). */
    icon?: ReactNode;
    /** Shows this container in the sidebar (MIP-3296). Set by the header only where a note
     *  sidebar exists; without it the crumb stays a plain label and its menu row is disabled. */
    onReveal?: () => void;
}

interface NoteBreadcrumbsProps {
    /** Icon element to display at the start */
    icon: ReactNode;
    /** Label text for the root breadcrumb */
    label: string;
    /** Color theme: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' */
    color: "primary" | "success" | "warning" | "danger" | "neutral";
    /** Chain of note nodes to display as breadcrumbs */
    noteChain: BreadcrumbNode[] | null | undefined;
    /** Callback when a breadcrumb node is clicked */
    onNodeClick: (noteId: number) => void;
    /** Optional container ancestry shown BEFORE the note chain as
     *  non-interactive context labels (outermost-first): sidebar folders
     *  for My notes, Project→Task for task notes, Channel→Thread for chat
     *  notes. */
    contextCrumbs?: ContextCrumb[] | null;
    /** Maximum characters to show before truncating (default: 14) */
    maxTitleLength?: number;
    /** How many trailing crumbs stay visible when the trail is
     *  collapsed — the parent and the current note by default. The root
     *  badge is always shown on top of these. */
    visibleTail?: number;
}

/** One entry in the combined trail. Context crumbs (containers) and note
 *  nodes render differently but collapse as a single sequence: what the
 *  user wants is the last two crumbs regardless of which kind they are,
 *  and a note only one folder deep would otherwise hide its folder while
 *  keeping nothing. */
type TrailItem =
    | { kind: "context"; id: string; crumb: ContextCrumb }
    | { kind: "note"; id: string; node: BreadcrumbNode; isCurrent: boolean };

// Static category-color presets. The first three keys (primary/success/
// warning) are FUNCTIONAL carve-outs: each maps to a distinct note category
// (My / Task / Chat) so users tell categories apart by hue at a glance.
// Do NOT collapse these into the unified purple brand palette.
// `danger` uses the palette dangerTint family (purple-pink) and `neutral`
// stays gray — both are presets without a current functional caller.
const colorSchemes = {
    primary: {
        // My Notes — indigo.
        // and getTypeColor (RecentNoteItem) so all 3 surfaces match.
        bg: "linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(99,102,241,0.08) 100%)",
        iconBg: "linear-gradient(135deg, #818cf8 0%, #6366f1 100%)",
        text: "#6366f1",
        hoverBg: "rgba(99,102,241,0.08)",
        activeBg: "rgba(99,102,241,0.15)",
    },
    success: {
        // Task Notes — green (functional carve-out).
        bg: "linear-gradient(135deg, rgba(34,197,94,0.12) 0%, rgba(16,185,129,0.08) 100%)",
        iconBg: "linear-gradient(135deg, #22c55e 0%, #10b981 100%)",
        text: "#22c55e",
        hoverBg: "rgba(34,197,94,0.08)",
        activeBg: "rgba(34,197,94,0.15)",
    },
    warning: {
        // Chat Notes — orange (functional carve-out).
        bg: "linear-gradient(135deg, rgba(251,146,60,0.12) 0%, rgba(245,158,11,0.08) 100%)",
        iconBg: "linear-gradient(135deg, #fb923c 0%, #f59e0b 100%)",
        text: "#f59e0b",
        hoverBg: "rgba(251,146,60,0.08)",
        activeBg: "rgba(251,146,60,0.15)",
    },
    danger: {
        // Palette dangerTint family (purple-pink). Currently unused preset.
        bg: "linear-gradient(135deg, rgba(var(--gp-tint-danger-rgb), 0.12) 0%, rgba(var(--gp-tint-danger-alt-rgb), 0.08) 100%)",
        iconBg: "linear-gradient(135deg, var(--gp-tint-danger) 0%, var(--gp-tint-danger-alt) 100%)",
        text: "var(--gp-tint-danger-alt)",
        hoverBg: "rgba(var(--gp-tint-danger-rgb), 0.08)",
        activeBg: "rgba(var(--gp-tint-danger-rgb), 0.15)",
    },
    neutral: {
        bg: "linear-gradient(135deg, rgba(107,114,128,0.12) 0%, rgba(75,85,99,0.08) 100%)",
        iconBg: "linear-gradient(135deg, #6b7280 0%, #4b5563 100%)",
        text: "#6b7280",
        hoverBg: "rgba(107,114,128,0.08)",
        activeBg: "rgba(107,114,128,0.15)",
    },
};

export const NoteBreadcrumbs = ({
    icon,
    label,
    color,
    noteChain,
    onNodeClick,
    contextCrumbs,
    maxTitleLength = 14,
    visibleTail = DEFAULT_VISIBLE_TAIL,
}: NoteBreadcrumbsProps) => {
    const isMobile = useIsMobile();
    const { t } = useTranslation();
    const scheme = colorSchemes[color];
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    // Containers and note nodes collapse as ONE sequence — see
    // `TrailItem`. Built here so the collapse maths never has to know
    // which kind an entry is.
    const trail = useMemo<TrailItem[]>(() => {
        const items: TrailItem[] = [];
        for (const crumb of contextCrumbs ?? []) {
            items.push({ kind: "context", id: `ctx-${crumb.key}`, crumb });
        }
        const chain = noteChain ?? [];
        chain.forEach((node, index) => {
            items.push({
                kind: "note",
                id: `note-${node.noteId}-${index}`,
                node,
                isCurrent: index === chain.length - 1,
            });
        });
        return items;
    }, [contextCrumbs, noteChain]);

    const { hidden, visible } = useMemo(
        () => collapseCrumbs(trail, visibleTail),
        [trail, visibleTail]
    );

    // Auto-scroll to the rightmost position when noteChain changes.
    // Must run before any early return so the hook order is stable across
    // renders (react-hooks/rules-of-hooks) — `isMobile` flipping would
    // otherwise change the hook count and crash React.
    useEffect(() => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollLeft = scrollContainerRef.current.scrollWidth;
        }
    }, [noteChain, contextCrumbs]);

    // Hidden on mobile per design — the compact mobile header already
    // shows the current note title; the full breadcrumb trail is
    // desktop chrome that would line-wrap awkwardly at 390px anyway.
    if (isMobile) return null;

    const shown = visible;
    const canExpand = hidden.length > 0;

    const truncateTitle = (title: string) => {
        if (title.length > maxTitleLength) {
            return `${title.slice(0, maxTitleLength)}...`;
        }
        return title;
    };

    const contextCrumbSx = {
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        padding: "4px 10px",
        borderRadius: "6px",
        color: "text.tertiary",
        fontWeight: 500,
        fontSize: "0.875rem",
        lineHeight: 1.43,
        whiteSpace: "nowrap",
    } as const;
    const contextCrumbBody = (crumb: ContextCrumb) => (
        <>
            {crumb.icon && (
                <Box
                    sx={{
                        display: "inline-flex",
                        color: scheme.text,
                        opacity: 0.65,
                        "& svg": { fontSize: 15 },
                    }}
                >
                    {crumb.icon}
                </Box>
            )}
            <span>{truncateTitle(crumb.label)}</span>
        </>
    );

    return (
        <Stack
            ref={scrollContainerRef}
            alignItems="center"
            direction="row"
            spacing={0.5}
            sx={{
                flexWrap: "nowrap",
                rowGap: 0.5,
                overflowX: "auto",
                overflowY: "hidden",
                whiteSpace: "nowrap",
                scrollbarWidth: "thin",
                scrollbarColor: `${scheme.text} rgba(0,0,0,0.04)`,
                "&::-webkit-scrollbar": {
                    height: "6px",
                },
                "&::-webkit-scrollbar-thumb": {
                    backgroundColor: "rgba(100,116,139,0.18)",
                    borderRadius: "4px",
                },
                "&::-webkit-scrollbar-track": {
                    backgroundColor: "transparent",
                },
                maxWidth: "100%",
            }}
        >
            {/* Root Badge */}
            <Box
                sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.75,
                    px: 1.25,
                    py: 0.5,
                    borderRadius: "8px",
                    background: scheme.bg,
                    backdropFilter: "blur(8px)",
                    border: "1px solid",
                    borderColor: `color-mix(in srgb, ${scheme.text} 20%, transparent)`,
                    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                    "&:hover": {
                        transform: "translateY(-1px)",
                        boxShadow: `0 4px 12px color-mix(in srgb, ${scheme.text} 15%, transparent)`,
                    },
                }}
            >
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 22,
                        height: 22,
                        borderRadius: "6px",
                        background: scheme.iconBg,
                        color: "#fff",
                        "& svg": {
                            fontSize: 14,
                        },
                    }}
                >
                    {icon}
                </Box>
                <Typography
                    level="body-sm"
                    sx={{
                        fontWeight: 600,
                        letterSpacing: "-0.01em",
                        color: scheme.text,
                    }}
                >
                    {label}
                </Typography>
            </Box>

            {/* The "..." control (MIP-3296): a menu of the hidden crumbs, outermost first. A note
                opens that note; a container is shown in the sidebar (nothing else changes). */}
            {canExpand && (
                <Stack alignItems="center" direction="row" spacing={0.5}>
                    <ChevronRightIcon sx={{ fontSize: 16, color: "neutral.400", opacity: 0.7 }} />
                    <Dropdown>
                        <AppTooltip placement="bottom" size="sm" title={t.notes.header.showPath}>
                            <MenuButton
                                slots={{ root: "button" }}
                                aria-label={t.notes.header.showHiddenCrumbs.replace(
                                    "{count}",
                                    String(hidden.length)
                                )}
                                slotProps={{
                                    root: {
                                        style: {
                                            display: "inline-flex",
                                            alignItems: "center",
                                            background: "transparent",
                                            border: "none",
                                            padding: "4px 8px",
                                            borderRadius: 6,
                                            cursor: "pointer",
                                            color: "inherit",
                                        },
                                        className: "NoteCrumbsMenuButton",
                                    },
                                }}
                                sx={{
                                    color: "text.tertiary",
                                    transition:
                                        "color 0.15s ease-out, background-color 0.15s ease-out",
                                    "&:hover, &[aria-expanded='true']": {
                                        color: scheme.text,
                                        background: `${scheme.hoverBg} !important`,
                                    },
                                    "&:focus-visible": {
                                        outline: `2px solid ${scheme.text}`,
                                        outlineOffset: "2px",
                                    },
                                }}
                            >
                                <MoreHorizRoundedIcon sx={{ fontSize: 18 }} />
                            </MenuButton>
                        </AppTooltip>
                        <MenuSurface
                            aria-label={t.notes.header.hiddenPathMenu}
                            placement="bottom-start"
                            sx={{
                                maxHeight: 320,
                                maxWidth: 320,
                                minWidth: 200,
                                overflowY: "auto",
                            }}
                        >
                            {hidden.map((item, depth) => {
                                const isContext = item.kind === "context";
                                const name = isContext ? item.crumb.label : item.node.title;
                                const onPick = isContext
                                    ? item.crumb.onReveal
                                    : () => onNodeClick(item.node.noteId);
                                const row = (
                                    <MenuRow
                                        key={item.id}
                                        disabled={!onPick}
                                        sx={{ pl: `${8 + depth * 12}px` }}
                                        icon={
                                            isContext ? (
                                                (item.crumb.icon ?? <DescriptionRoundedIcon />)
                                            ) : (
                                                <DescriptionRoundedIcon />
                                            )
                                        }
                                        onClick={onPick}
                                    >
                                        <Box
                                            component="span"
                                            sx={{
                                                minWidth: 0,
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            {name}
                                        </Box>
                                    </MenuRow>
                                );
                                return (
                                    <AppTooltip
                                        key={item.id}
                                        placement="right"
                                        size="sm"
                                        title={name}
                                    >
                                        <span style={{ display: "block" }}>{row}</span>
                                    </AppTooltip>
                                );
                            })}
                        </MenuSurface>
                    </Dropdown>
                </Stack>
            )}

            {/* The trail itself. Context crumbs are labels, or buttons that
                show the container in the sidebar; note nodes open the note. Both come from
                one collapsed sequence so the "last two crumbs" rule holds
                across the boundary between them. */}
            {shown.map((item) => (
                <Stack key={item.id} alignItems="center" direction="row" spacing={0.5}>
                    <ChevronRightIcon sx={{ fontSize: 16, color: "neutral.400", opacity: 0.7 }} />
                    <AppTooltip
                        maxWidth={280}
                        placement="bottom"
                        size="sm"
                        title={item.kind === "context" ? item.crumb.label : item.node.title}
                    >
                        {item.kind === "context" ? (
                            item.crumb.onReveal ? (
                                <Typography
                                    aria-label={`${t.notes.header.revealInSidebar}: ${item.crumb.label}`}
                                    component="button"
                                    level="body-sm"
                                    sx={{
                                        ...contextCrumbSx,
                                        background: "transparent",
                                        border: "none",
                                        fontFamily: "inherit",
                                        cursor: "pointer",
                                        transition:
                                            "color 0.15s ease-out, background-color 0.15s ease-out",
                                        "&:hover": {
                                            color: scheme.text,
                                            background: scheme.hoverBg,
                                        },
                                        "&:active": { background: scheme.activeBg },
                                        "&:focus-visible": {
                                            outline: `2px solid ${scheme.text}`,
                                            outlineOffset: "2px",
                                        },
                                    }}
                                    onClick={item.crumb.onReveal}
                                >
                                    {contextCrumbBody(item.crumb)}
                                </Typography>
                            ) : (
                                <Box sx={contextCrumbSx}>{contextCrumbBody(item.crumb)}</Box>
                            )
                        ) : (
                            <Typography
                                component="button"
                                level="body-sm"
                                sx={{
                                    background: item.isCurrent ? scheme.activeBg : "transparent",
                                    border: "none",
                                    padding: "4px 10px",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    fontWeight: item.isCurrent ? 600 : 500,
                                    color: item.isCurrent ? scheme.text : "text.secondary",
                                    transition: "all 0.15s ease-out",
                                    position: "relative",
                                    overflow: "hidden",
                                    "&::before": {
                                        content: '""',
                                        position: "absolute",
                                        inset: 0,
                                        borderRadius: "6px",
                                        background: scheme.hoverBg,
                                        opacity: 0,
                                        transition: "opacity 0.15s ease-out",
                                    },
                                    "&:hover": {
                                        color: scheme.text,
                                        "&::before": { opacity: 1 },
                                    },
                                    "&:active": {
                                        transform: "scale(0.98)",
                                        "&::before": {
                                            background: scheme.activeBg,
                                            opacity: 1,
                                        },
                                    },
                                    "&:focus-visible": {
                                        outline: `2px solid ${scheme.text}`,
                                        outlineOffset: "2px",
                                    },
                                }}
                                onClick={() => onNodeClick(item.node.noteId)}
                            >
                                <span style={{ position: "relative", zIndex: 1 }}>
                                    <bdi>{truncateTitle(item.node.title)}</bdi>
                                </span>
                            </Typography>
                        )}
                    </AppTooltip>
                </Stack>
            ))}
        </Stack>
    );
};
