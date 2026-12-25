import { useNoteModalHostZIndex } from "../../components/modals/noteModalHostZIndex";
import type { MoreMenuItem } from "../../components/ui/MoreMenu";
import { useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { ReportIcon } from "./ReportIcon";
import { openReport, type ReportSubject, type ReportTarget } from "./reportStore";
import { useSafetyOn } from "./safetySwitch";

const LABEL = {
    message: "reportMessage",
    comment: "reportComment",
    note: "reportNote",
    person: "reportPerson",
    answer: "reportAnswer",
} as const satisfies Record<ReportSubject, string>;

export type ReportMenuItem = MoreMenuItem & { visible: true; kind: "report" };

/**
 * "Report …", the last item of a "…" menu, as a list to spread into its items. Empty while the
 * switch is off, and when `target` is null: the reader's own words, or nobody's.
 */
export const useReportMenuItems = (target: ReportTarget | null): ReportMenuItem[] => {
    const { t } = useTranslation(withSafety);
    const on = useSafetyOn();
    // A chat or a note previewed in a dialog: ours opens above it.
    const noteHostZ = useNoteModalHostZIndex();
    if (!on || !target) return [];
    return [
        {
            danger: true,
            icon: <ReportIcon sx={{ fontSize: 18 }} />,
            id: "report",
            kind: "report",
            label: t.safety.menu[LABEL[target.subject]],
            onClick: () => openReport({ hostZIndex: noteHostZ ?? undefined, ...target }),
            visible: true,
        },
    ];
};
