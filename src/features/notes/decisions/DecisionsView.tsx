import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Box, Button, Input, Option, Select, Typography } from "@mui/joy";
import { useNavigate } from "react-router-dom";

import { FAB_CLEARANCE_VAR } from "../../../components/layout/spotlightFabPosition";
import { SegmentedChips } from "../../../components/ui/dashboard/SegmentedChips";
import { EmptyState } from "../../../components/ui/feedback/EmptyState";
import { ErrorState } from "../../../components/ui/feedback/ErrorState";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { PageHeader } from "../../../components/ui/page/PageHeader";
import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { fmt, useTranslation } from "../../../i18n";
import { withDecisions } from "../../../i18n/sections/decisions";
import { taskPath } from "../../../services/notifications/intentDestination";
import { g, type } from "../../../theme/tokens";
import { UserProps } from "../../../types/admin";
import { smoothScrollBehavior } from "../../../utils/motion";
import { openConnectSteps } from "../../inbox/agentWork/openConnectSteps";
import { groupLabel, rowDate } from "./dateGroups";
import { DecisionItem } from "./DecisionItem";
import {
    Decision,
    decisionKey,
    decisionNotePath,
    DecisionNoteRef,
    DecisionView,
} from "./decisionsApi";
import { useDecisionList } from "./useDecisionList";

type Props = {
    myself: UserProps;
    /** False while the list is kept but not shown. */
    active: boolean;
    /** Goes up when the notes changed. */
    version: number;
    /** A phone: the way back to the notes' list. */
    onBack?: () => void;
};

const SEARCH_DELAY_MS = 250;
const FLASH_MS = 1400;
const NARROW = "@container (max-width: 600px)";

/** MIP-4235: the team's decisions, what people decided first. */
export const DecisionsView = ({ myself, active, version, onBack }: Props) => {
    const { t, locale } = useTranslation(withDecisions);
    const d = t.decisions;
    const navigate = useNavigate();
    const urlLinkModal = useUrlLinkModal();

    const [view, setView] = useState<DecisionView | null>(null);
    const [projectId, setProjectId] = useState<number | null>(null);
    const [text, setText] = useState("");
    const [query, setQuery] = useState("");
    const [openKey, setOpenKey] = useState<string | null>(null);
    const [flashKey, setFlashKey] = useState<string | null>(null);
    /** A replacing note that the filters hid: shown once the unfiltered rows are here. */
    const [wanted, setWanted] = useState<DecisionNoteRef | null>(null);
    const rows = useRef(new Map<string, HTMLElement>());

    useEffect(() => {
        const timer = window.setTimeout(() => setQuery(text), SEARCH_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [text]);

    const { page, current, failed, loadingMore, loadMore, retry } = useDecisionList(
        myself,
        { view, projectId, query },
        active,
        version
    );
    const shownView: DecisionView = view ?? page?.view ?? "people";

    const focusRow = useCallback((key: string) => {
        const row = rows.current.get(key);
        if (!row) return;
        row.scrollIntoView?.({ block: "center", behavior: smoothScrollBehavior() });
        row.querySelector("button")?.focus({ preventScroll: true });
        setFlashKey(key);
    }, []);

    useEffect(() => {
        if (flashKey === null) return;
        const timer = window.setTimeout(() => setFlashKey(null), FLASH_MS);
        return () => window.clearTimeout(timer);
    }, [flashKey]);

    const showAll = () => {
        setView("all");
        setProjectId(null);
        setText("");
        setQuery("");
    };

    const showReplacement = (note: DecisionNoteRef) => {
        const key = decisionKey(note);
        if (rows.current.has(key)) {
            focusRow(key);
            return;
        }
        showAll();
        setWanted(note);
    };

    useEffect(() => {
        if (!wanted || !current || view !== "all" || projectId !== null || query !== "") return;
        setWanted(null);
        const key = decisionKey(wanted);
        if (rows.current.has(key)) focusRow(key);
        // Further down than what is loaded: the note itself is the answer.
        else navigate(decisionNotePath(wanted));
    }, [wanted, current, view, projectId, query, focusRow, navigate]);

    const openTask = (decision: Decision) => {
        if (decision.projectId === null || decision.taskId === null) return;
        const path = taskPath(decision.projectId, decision.taskId);
        if (urlLinkModal) urlLinkModal.openModalByHref(path, { fullPageHref: path });
        else navigate(path);
    };

    const now = new Date();
    const filtered = projectId !== null || query.trim() !== "";

    const renderRows = () => {
        // Also over older rows: they do not answer the filters that are selected.
        if (failed && !current) return <ErrorState title={d.loadFailed} onRetry={retry} />;
        if (!page) return <SkeletonRows count={4} twoLines />;
        if (page.total === 0) {
            return (
                <EmptyState
                    action={{ label: d.connect, onClick: openConnectSteps }}
                    body={d.emptyBody}
                    data-empty="decisions"
                    title={d.emptyTitle}
                />
            );
        }
        if (page.items.length === 0) {
            return (
                <EmptyState
                    action={{ label: d.showAll, onClick: showAll }}
                    body={filtered ? d.noMatchBody : d.noneBody}
                    data-empty="decisions-none"
                    title={filtered ? d.noMatchTitle : d.noneTitle}
                />
            );
        }
        let heading = "";
        return (
            <>
                {page.items.map((decision) => {
                    const key = decisionKey(decision);
                    const date = new Date(decision.date);
                    const label = groupLabel(date, now, locale, d);
                    const first = label !== heading;
                    heading = label;
                    return (
                        <Fragment key={key}>
                            {first && (
                                <Typography
                                    component="h2"
                                    sx={{
                                        ...type("body-xs"),
                                        fontWeight: 600,
                                        color: g.text.tertiary,
                                        m: 0,
                                        px: 1,
                                        pt: 2,
                                        pb: 0.5,
                                    }}
                                >
                                    {label}
                                </Typography>
                            )}
                            <DecisionItem
                                dateText={rowDate(date, now, locale)}
                                decision={decision}
                                flash={flashKey === key}
                                myself={myself}
                                open={openKey === key}
                                rootRef={(element) => {
                                    if (element) rows.current.set(key, element);
                                    else rows.current.delete(key);
                                }}
                                onOpenNote={() => navigate(decisionNotePath(decision))}
                                onOpenTask={() => openTask(decision)}
                                onShowReplacement={showReplacement}
                                onToggle={() => setOpenKey(openKey === key ? null : key)}
                            />
                        </Fragment>
                    );
                })}
                {page.nextOffset !== null && (
                    <Box sx={{ display: "flex", justifyContent: "center", py: 1.5 }}>
                        <Button
                            color="neutral"
                            disabled={!current}
                            loading={loadingMore}
                            size="sm"
                            variant="outlined"
                            onClick={() => void loadMore()}
                        >
                            {d.loadMore}
                        </Button>
                    </Box>
                )}
            </>
        );
    };

    const controlSx = { [NARROW]: { minHeight: 40 } };

    return (
        <Box
            data-testid="decisions-view"
            sx={{
                containerType: "inline-size",
                display: "flex",
                flexDirection: "column",
                height: "100%",
                minHeight: 0,
                minWidth: 0,
                width: "100%",
            }}
        >
            <PageHeader
                title={d.title}
                leading={
                    onBack && (
                        <Button
                            color="neutral"
                            size="sm"
                            sx={{ minHeight: 40 }}
                            variant="plain"
                            startDecorator={
                                <ArrowBackRoundedIcon
                                    sx={{ '[dir="rtl"] &': { transform: "scaleX(-1)" } }}
                                />
                            }
                            onClick={onBack}
                        >
                            {d.back}
                        </Button>
                    )
                }
            />
            {page?.total !== 0 && (
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 1,
                        px: { xs: 1, md: 2 },
                        pt: 1.5,
                        pb: 0.5,
                        maxWidth: 860,
                        width: "100%",
                        boxSizing: "border-box",
                        mx: "auto",
                    }}
                >
                    <Box
                        sx={{
                            maxWidth: "100%",
                            overflowX: "auto",
                            py: 0.25,
                            [NARROW]: {
                                width: "100%",
                                "& [role=radiogroup] > *": {
                                    flexGrow: 1,
                                    maxWidth: "none",
                                    minHeight: 36,
                                },
                                "& .MuiChip-label": { flexGrow: 1, textAlign: "center" },
                            },
                        }}
                    >
                        <SegmentedChips
                            ariaLabel={d.whoLabel}
                            value={shownView}
                            options={(["people", "ai", "all"] as const).map((value) => ({
                                value,
                                label: fmt(d[value], { count: page?.counts[value] ?? 0 }),
                            }))}
                            onChange={setView}
                        />
                    </Box>
                    <Select
                        size="sm"
                        slotProps={{ button: { "aria-label": d.projectLabel } }}
                        sx={{ ...controlSx, minWidth: 140, maxWidth: "100%" }}
                        value={projectId ?? 0}
                        onChange={(_, value) => setProjectId(value || null)}
                    >
                        <Option value={0}>{d.allProjects}</Option>
                        {page?.projects.map((project) => (
                            <Option key={project.projectId} value={project.projectId}>
                                {project.projectName}
                            </Option>
                        ))}
                    </Select>
                    <Input
                        placeholder={d.search}
                        size="sm"
                        sx={{ ...controlSx, flex: "1 1 160px", minWidth: 0 }}
                        value={text}
                        slotProps={{
                            input: {
                                "aria-label": d.search,
                                autoComplete: "off",
                                name: "decision-search",
                                type: "search",
                            },
                        }}
                        startDecorator={
                            <SearchRoundedIcon sx={{ fontSize: 16, color: g.text.tertiary }} />
                        }
                        onChange={(e) => setText(e.target.value)}
                    />
                </Box>
            )}
            <Box sx={{ flex: 1, minHeight: 0, overflow: "hidden auto" }}>
                <Box
                    sx={{
                        maxWidth: 860,
                        mx: "auto",
                        px: { xs: 1, md: 2 },
                        // Room under the last row for the floating button on a phone.
                        pb: `calc(32px + var(${FAB_CLEARANCE_VAR}, 0px))`,
                        boxSizing: "border-box",
                    }}
                >
                    {renderRows()}
                </Box>
            </Box>
        </Box>
    );
};
