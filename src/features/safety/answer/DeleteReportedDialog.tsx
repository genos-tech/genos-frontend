import { useState } from "react";
import { Box, Checkbox } from "@mui/joy";

import { ConfirmDialog } from "../../../components/ui/modal/ConfirmDialog";
import { fmt, useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { g, type } from "../../../theme/tokens";
import { ReportQuote } from "../ReportQuote";

type Props = {
    title: string;
    quote: { author: string; time?: string; text: string };
    /** Deletes; what went wrong, or null when it is done. */
    onDelete: (tellAuthor: boolean) => Promise<string | null>;
    onClose: () => void;
};

/** Delete the reported item. Its author is told, unless the person who answers ticks the box. */
export const DeleteReportedDialog = ({ title, quote, onDelete, onClose }: Props) => {
    const { t } = useTranslation(withSafety);
    const a = t.safety.answer;
    const [quiet, setQuiet] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const name = quote.author;

    return (
        <ConfirmDialog
            cancelLabel={t.common.actions.cancel}
            confirmLabel={t.common.actions.delete}
            error={error}
            title={title}
            destructive
            open
            onClose={onClose}
            onConfirm={async () => {
                setError(null);
                const failed = await onDelete(!quiet);
                if (failed) setError(failed);
                else onClose();
            }}
        >
            <ReportQuote {...quote} />
            {name && (
                <Box sx={{ mt: 1.5 }}>
                    <Checkbox
                        checked={quiet}
                        label={fmt(a.dontTell, { name })}
                        size="sm"
                        onChange={(event) => setQuiet(event.target.checked)}
                    />
                    <Box
                        aria-live="polite"
                        sx={{ ...type("body-xs"), color: g.text.secondary, mt: 0.5 }}
                    >
                        {fmt(quiet ? a.notTold : a.told, { name })}
                    </Box>
                </Box>
            )}
        </ConfirmDialog>
    );
};
