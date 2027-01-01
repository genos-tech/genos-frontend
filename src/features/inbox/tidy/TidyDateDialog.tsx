// "Change date…" on a tidy report's line (MIP-4100): one of the two dates, picked by the person,
// for a line whose ready-made day is already past.

import { useState } from "react";
import { Box, Button, FormControl, FormLabel, Input, Typography } from "@mui/joy";

import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g, type } from "../../../theme/tokens";
import type { ReportMove } from "../utils/genosReportV2";

type Props = {
    move: ReportMove;
    /** "DEMO-4 Title" and why the line is there: what to choose the day by. */
    task: string;
    reason: string;
    todayIso: string;
    onClose: () => void;
    onPick: (date: string) => void;
};

export const TidyDateDialog = ({ move, task, reason, todayIso, onClose, onPick }: Props) => {
    const { t } = useTranslation(withInbox);
    const c = t.inbox.report;
    const [day, setDay] = useState("");
    // A typed day gets past the picker's `min`: a due date that is over is not one to move to.
    const over = move.field === "due_date" && day !== "" && day < todayIso;
    return (
        <ModalFrame
            open
            actions={
                <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, width: "100%" }}>
                    <Button color="neutral" size="sm" variant="plain" onClick={onClose}>
                        {c.tidyFixCancel}
                    </Button>
                    <Button disabled={!day || over} size="sm" onClick={() => onPick(day)}>
                        {c.tidyDateSave}
                    </Button>
                </Box>
            }
            size="sm"
            title={c.tidyDateTitle}
            onClose={onClose}
        >
            <Box sx={{ mb: 1.5 }}>
                <Typography dir="auto" sx={{ ...type("body-sm"), color: g.text.primary }}>
                    {task}
                </Typography>
                <Typography dir="auto" sx={{ ...type("body-xs"), color: g.text.secondary }}>
                    {reason}
                </Typography>
            </Box>
            {move.owner && (
                <Typography dir="auto" sx={{ ...type("body-sm"), color: g.text.secondary, mb: 1 }}>
                    {fmt(c.tidyTheirs, { task: move.displayId, name: move.owner })}
                </Typography>
            )}
            <FormControl>
                <FormLabel>{`${move.displayId} · ${c.tidyDateField}`}</FormLabel>
                <Input
                    autoFocus
                    slotProps={{
                        input: { min: move.field === "due_date" ? todayIso : undefined },
                    }}
                    type="date"
                    value={day}
                    onChange={(event) => setDay(event.target.value)}
                />
            </FormControl>
        </ModalFrame>
    );
};
