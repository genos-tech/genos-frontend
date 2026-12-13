/**
 * The page `graphHeaderOneRowMIP3205.test.ts` loads: the REAL task graph header facts in the REAL
 * dialog frame, with as many facts as a header can show. `?view=graph` adds what only the Graph
 * view has (the verdict, the overdue and due-soon counts). No backend.
 */
import "@fontsource-variable/geist/index.css";
import "../../index.css";
import "../../App.css";

import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import { IconButton } from "@mui/joy";
import { createRoot } from "react-dom/client";

import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { publishOpenableProjects } from "../../features/admin/services/projectProfileLink";
import { GraphHeaderFacts } from "../../features/tasks/diagram/components/GraphHeaderFacts";
import { ScheduleOverview } from "../../features/tasks/diagram/types";
import { I18nProvider } from "../../i18n";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";

const graph = new URLSearchParams(window.location.search).get("view") === "graph";

const OVERVIEW: ScheduleOverview = {
    spanStart: "2026-12-01",
    spanEnd: "2027-01-24",
    spanDays: 55,
    total: 128,
    closed: 74,
    sprint: {
        sprintId: 1,
        name: "Sprint 17 (2026) release hardening and follow-ups",
        startDate: "2026-12-07",
        endDate: "2026-12-20",
    } as ScheduleOverview["sprint"],
    overdueCount: 12,
    dueSoonCount: 23,
    blockedCount: 14,
    health: { tone: "on-track", actualPct: 58, expectedPct: 40 },
    burndown: null,
};

publishOpenableProjects([1]);

const facts = {
    closedToggle: (
        <IconButton aria-label="toggle closed" size="sm" variant="plain">
            <VisibilityOffRoundedIcon />
        </IconButton>
    ),
    graphVerdicts: graph,
    headerHealth: OVERVIEW.health,
    hostZIndex: 9999,
    overview: OVERVIEW,
    projectId: 1,
    workingDays: [1, 2, 3, 4, 5, 6],
};

createRoot(document.getElementById("root")!).render(
    <ColorThemeProvider>
        <I18nProvider>
            <ModalFrame
                description="v1.0 Public Launch"
                headerAccessory={<GraphHeaderFacts {...facts} placement="header" />}
                size="canvas"
                title="Task graph"
                fillBody
                flush
                open
                onClose={() => {}}
            >
                <GraphHeaderFacts {...facts} placement="phone" />
            </ModalFrame>
        </I18nProvider>
    </ColorThemeProvider>
);
