import { Box, Button, Typography } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { g } from "../../../theme/tokens";
import { extractYYYYMMDDHHMM } from "../../../utils/dateUtils";
import { ReportCard } from "./ReportCard";
import type { SupportReportsState } from "./useSupportReports";

type Props = NonNullable<SupportReportsState["list"]>;

/** The reports for Genos support, above the reader's own requests. */
export const SupportReports = ({ rows, more, loading, failed, onSettled }: Props) => {
    const { t } = useTranslation(withSafety);
    const a = t.safety.answer;
    return (
        <Box component="section" data-testid="support-reports">
            <Typography
                component="h2"
                level="title-sm"
                sx={{ color: g.text.secondary, px: 2, pt: 1.5, pb: 0.5 }}
            >
                {a.supportList}
            </Typography>
            {rows.map((row) => (
                <ReportCard
                    key={row.id}
                    fallback={a.loading}
                    reportId={row.id}
                    meta={
                        <Typography level="body-xs" sx={{ flexShrink: 0 }}>
                            {extractYYYYMMDDHHMM(row.createdAt)}
                        </Typography>
                    }
                    onAnswered={() => onSettled(row.id)}
                    onGone={() => onSettled(row.id)}
                />
            ))}
            {failed && (
                <Typography color="danger" level="body-xs" role="alert" sx={{ px: 2, pt: 1 }}>
                    {a.failed}
                </Typography>
            )}
            {more && (
                <Button
                    color="neutral"
                    loading={loading}
                    size="sm"
                    sx={{ mx: 2, my: 1 }}
                    variant="outlined"
                    onClick={() => void more()}
                >
                    {a.more}
                </Button>
            )}
        </Box>
    );
};
