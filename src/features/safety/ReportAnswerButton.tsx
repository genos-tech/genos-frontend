import { IconButton } from "@mui/joy";

import { AppTooltip } from "../../components/ui/AppTooltip";
import { topOverlayZIndex } from "../../components/ui/modal/overlayStack";
import { useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { plainAnswer } from "./plainAnswer";
import { ReportIcon } from "./ReportIcon";
import { openReport } from "./reportStore";
import { useSafetyOn } from "./safetySwitch";

type Props = {
    /** The AgentRun of the answer: what the server copies into the report. */
    runId: string;
    answer: string;
};

/** "Report" among the buttons under an answer of the Genos assistant. Nothing while the switch is
 *  off. */
export const ReportAnswerButton = ({ runId, answer }: Props) => {
    const { t } = useTranslation(withSafety);
    const on = useSafetyOn();
    if (!on) return null;
    const label = t.safety.menu.reportAnswer;
    return (
        <AppTooltip title={label}>
            <IconButton
                aria-label={label}
                color="neutral"
                size="sm"
                sx={{ minWidth: 0, p: "3px" }}
                variant="plain"
                onClick={() =>
                    openReport({
                        subject: "answer",
                        item: { kind: "assistant_answer", runId },
                        quote: { body: plainAnswer(answer) },
                        // The dialog is drawn by App, not inside the window the answer is in
                        // (Spotlight, an Ask dialog).
                        hostZIndex: topOverlayZIndex(),
                    })
                }
            >
                <ReportIcon sx={{ fontSize: 15 }} />
            </IconButton>
        </AppTooltip>
    );
};
