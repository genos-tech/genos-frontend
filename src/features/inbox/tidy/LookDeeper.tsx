// "Look deeper" under a tidy report (MIP-4097): the rules are free, a closer look by Genos is not.
// The first press shows what it is expected to cost and spends nothing; the second opens Genos with
// the skill written in the question, and the person sends it (or not) themselves.

import { useId, useRef, useState } from "react";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import { Box, Button, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { focusRing, g, type } from "../../../theme/tokens";
import { formatCredits } from "../../../utils/formatCredits";
import { requestAskGenosWithDraft } from "../../spotlight/askGenosAbout";
import type { ReportDeeper } from "../utils/genosReportV2";
import { useTidyReportOn } from "./tidyReportSwitch";

type Props = { deeper: ReportDeeper; projectName: string };

/** The least the card names as the most, in credits: a report made before MIP-4159 carries a low
 *  estimate, and one request can be charged this much. */
const LEAST_MAX_CREDITS = 5;

const buttonSx = {
    minHeight: { xs: 40, sm: 32 },
    "&:focus-visible": focusRing,
} as const;

export const LookDeeper = ({ deeper, projectName }: Props) => {
    const { t } = useTranslation(withInbox);
    const c = t.inbox.report;
    const on = useTidyReportOn();
    const [open, setOpen] = useState(false);
    const uid = useId();
    const toggleRef = useRef<HTMLButtonElement>(null);
    if (!on) return null;
    return (
        <Box
            data-tidy-deeper={open ? "open" : ""}
            sx={{ mb: 1 }}
            onClick={(event) => event.stopPropagation()}
        >
            <Button
                ref={toggleRef}
                aria-controls={open ? uid : undefined}
                aria-expanded={open}
                color="neutral"
                size="sm"
                startDecorator={<AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />}
                sx={buttonSx}
                variant="outlined"
                onClick={() => setOpen((v) => !v)}
            >
                {c.tidyDeeper}
            </Button>
            {open && (
                <Box
                    id={uid}
                    sx={{
                        mt: 1,
                        p: 1.5,
                        border: "1px solid",
                        borderColor: g.border.subtle,
                        borderRadius: g.radius.md,
                        background: g.surface.default,
                    }}
                >
                    <Typography sx={{ ...type("title-sm"), color: g.text.primary }}>
                        {fmt(c.tidyDeeperCost, {
                            max: formatCredits(Math.max(deeper.to / 1000, LEAST_MAX_CREDITS)),
                        })}
                    </Typography>
                    <Typography sx={{ ...type("body-sm"), color: g.text.secondary, mt: 0.25 }}>
                        {c.tidyDeeperBody}
                    </Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
                        <Button
                            size="sm"
                            sx={buttonSx}
                            onClick={() => {
                                setOpen(false);
                                requestAskGenosWithDraft(`/${deeper.skill} ${projectName}`.trim());
                            }}
                        >
                            {c.tidyDeeperOpen}
                        </Button>
                        <Button
                            color="neutral"
                            size="sm"
                            sx={buttonSx}
                            variant="plain"
                            onClick={() => {
                                setOpen(false);
                                // The box goes, and with it the button that had the focus.
                                toggleRef.current?.focus();
                            }}
                        >
                            {c.tidyDeeperCancel}
                        </Button>
                    </Box>
                </Box>
            )}
        </Box>
    );
};
