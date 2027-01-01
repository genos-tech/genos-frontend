import { useId, useState } from "react";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { Box, Button, Typography } from "@mui/joy";

import { useTranslation } from "../../i18n";
import { withAiFacts } from "../../i18n/sections/aiFacts";

/**
 * The four questions a person has about a connected AI app (MIP-4209): what it keeps, who sees
 * it, whether two clients can mix, and how to undo. Closed until asked for, so that the page it
 * sits on (the approval page, Settings → Developer → Connected apps) stays short.
 *
 * Every sentence is a promise about the product: check it against the server before editing.
 */
export const AiAppFacts = () => {
    const { t } = useTranslation(withAiFacts);
    const f = t.aiFacts;
    const panelId = useId();
    const [open, setOpen] = useState(false);
    const answers = [
        [f.keepsQ, f.keepsA],
        [f.seesQ, f.seesA],
        [f.mixQ, f.mixA],
        [f.undoQ, f.undoA],
    ];

    return (
        <Box sx={{ minWidth: 0 }}>
            <Button
                aria-controls={panelId}
                aria-expanded={open}
                color="neutral"
                size="sm"
                sx={{ px: 0.5, textAlign: "start", justifyContent: "flex-start" }}
                variant="plain"
                endDecorator={
                    <ExpandMoreRoundedIcon sx={{ transform: open ? "rotate(180deg)" : "none" }} />
                }
                onClick={() => setOpen((v) => !v)}
            >
                {f.title}
            </Button>
            <Box component="dl" hidden={!open} id={panelId} sx={{ m: 0, px: 0.5 }}>
                {answers.map(([question, answer]) => (
                    <Box key={question} sx={{ mt: 1 }}>
                        <Typography component="dt" level="title-sm">
                            {question}
                        </Typography>
                        <Typography component="dd" level="body-sm" sx={{ m: 0 }}>
                            {answer}
                        </Typography>
                    </Box>
                ))}
            </Box>
        </Box>
    );
};
