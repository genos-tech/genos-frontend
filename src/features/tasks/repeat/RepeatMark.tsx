import RepeatRoundedIcon from "@mui/icons-material/RepeatRounded";

import { InfoTip } from "../../../components/ui/InfoTip";
import { useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { g } from "../../../theme/tokens";
import type { TaskRepeatRowProps } from "../../../types/tasks";
import { markWords } from "./repeatWords";
import { useTaskRepeatsOn } from "./taskRepeatSwitch";

type Props = { repeat: TaskRepeatRowProps | null | undefined };

/**
 * The small mark of a repeating task in the table, on the board and in the phone list
 * (MIP-4106). Hover or a tap says the rule. A task without a repeat costs nothing here.
 */
export const RepeatMark = ({ repeat }: Props) => (repeat ? <Mark repeat={repeat} /> : null);

const Mark = ({ repeat }: { repeat: TaskRepeatRowProps }) => {
    const { t, locale } = useTranslation(withTasks);
    const on = useTaskRepeatsOn();
    if (!on) return null;
    const words = markWords(repeat, t.tasks.repeat, locale);
    return (
        // A tap says the rule; it must not also open the card or edit the title it sits in.
        <span
            data-repeat-mark={repeat.state}
            style={{ display: "inline-flex", flexShrink: 0 }}
            onClick={(e) => e.stopPropagation()}
        >
            <InfoTip
                label={words}
                tabIndex={-1}
                title={words}
                sx={{
                    position: "relative",
                    display: "inline-flex",
                    color: repeat.state === "paused" ? g.text.tertiary : g.accent.text,
                    "--Icon-color": "currentColor",
                    // A bigger place to tap around a 16px mark; it does not move the layout.
                    "&::after": { content: '""', position: "absolute", inset: "-8px" },
                }}
            >
                <RepeatRoundedIcon sx={{ fontSize: 16 }} aria-hidden />
            </InfoTip>
        </span>
    );
};
