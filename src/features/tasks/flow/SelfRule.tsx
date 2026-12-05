/**
 * A rule that sets the status it starts from (MIP-2623): it has no arrow, so what an arrow
 * would show (off, needs fix, the warnings) is said with its sentence.
 */
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { g, type } from "../../../theme/tokens";
import { RuleSummary } from "../automation/RuleSentence";
import type { FlowRuleItem } from "./buildStatusFlow";
import { FADED } from "./flowStyles";

export const SelfRule = ({ item }: { item: FlowRuleItem }) => {
    const { t } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const mark = item.needsFix ? words.needsFix : item.off ? words.off : "";
    return (
        <Box data-testid="flow-self-rule" sx={{ py: 0.5, opacity: item.off ? FADED : 1 }}>
            <Box
                sx={{
                    ...type("body-sm"),
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    columnGap: 0.75,
                    fontWeight: 500,
                    color: g.text.primary,
                }}
            >
                <bdi>{item.rule.name}</bdi>
                {item.needsFix && (
                    <ErrorOutlineRoundedIcon sx={{ fontSize: 14, color: g.danger.text }} />
                )}
                {mark && (
                    <Box
                        component="span"
                        sx={{ color: item.needsFix ? g.danger.text : g.text.tertiary }}
                    >
                        {mark}
                    </Box>
                )}
                {item.warnings.length > 0 && (
                    <WarningAmberRoundedIcon
                        aria-label={words.warning}
                        role="img"
                        sx={{ fontSize: 15, color: g.warning.text }}
                    />
                )}
            </Box>
            <RuleSummary rule={item.rule} />
        </Box>
    );
};
