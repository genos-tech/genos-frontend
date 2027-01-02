// Monthly AI credit balance — the customer-facing view of the credit
// engine.
//
// RENDERED ONLY when the backend serves a `credits` block, which it does
// exactly when credits are the authoritative limit. That payload-shape
// switch is the same contract the effort picker uses, and it is what
// lets this ship before the server flips: a client that showed a credit
// balance while the server still enforced daily ask counts would be
// telling the user about a limit that isn't limiting them.
//
// Deliberately NOT shown alongside the daily ask rows. Under credits
// those counters still increment (Free's abuse breaker reads one) but
// they no longer describe anything the user is subject to, and two
// limits on screen when only one applies is worse than the old UI.

import { useMemo } from "react";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import { Box, LinearProgress, Stack, Typography } from "@mui/joy";

import { canBuyHere } from "../../../features/webPart/webPart";
import { fmt, useTranslation } from "../../../i18n";
import { withSettings } from "../../../i18n/sections/settings";
import { CreditsBlock } from "../../../services/agentApi";
import { formatCredits } from "../../../utils/formatCredits";

/** Whole calendar days from today to the reset; `null` for a date that cannot be read. */
const daysUntil = (periodEndIso: string): number | null => {
    const end = new Date(periodEndIso);
    if (Number.isNaN(end.getTime())) return null;
    const startOfDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.round((startOfDay(end) - startOfDay(new Date())) / 86_400_000);
};

/**
 * "Resets today / tomorrow / in N days" from the server's ISO instant.
 *
 * The server sends a DATE, not a day count, so a page left open
 * overnight recomputes instead of showing yesterday's answer. Counts
 * whole calendar days remaining rather than 24h blocks — "resets in 1
 * day" the evening before a reset reads correctly, where a duration
 * would say "in 0 days".
 */
const useResetLabel = (periodEndIso: string): string => {
    const { t } = useTranslation(withSettings);
    return useMemo(() => {
        const days = daysUntil(periodEndIso);
        if (days === null) return "";
        if (days <= 0) return t.settings.llmModel.creditsResetsToday;
        if (days === 1) return t.settings.llmModel.creditsResetsTomorrow;
        return fmt(t.settings.llmModel.creditsResetsInDays, { days });
    }, [periodEndIso, t]);
};

/** The same day, in words that fit inside a sentence: "Your AI credits reset {when}". */
const useResetWhen = (periodEndIso: string): string => {
    const { t } = useTranslation(withSettings);
    const days = daysUntil(periodEndIso);
    if (days === null) return "";
    if (days <= 0) return t.settings.llmModel.creditsWhenToday;
    if (days === 1) return t.settings.llmModel.creditsWhenTomorrow;
    return fmt(t.settings.llmModel.creditsWhenInDays, { days });
};

type Props = {
    credits: CreditsBlock;
    /** Hide the upgrade hint (e.g. the Plan & Usage tab already sells). */
    hideUpgradeNote?: boolean;
    tier?: string;
};

export const CreditBalance = ({ credits, hideUpgradeNote, tier }: Props) => {
    const { t } = useTranslation(withSettings);
    const resetLabel = useResetLabel(credits.period_end_iso);
    const resetWhen = useResetWhen(credits.period_end_iso);

    if (credits.unlimited || credits.limit === null || credits.balance === null) {
        return (
            <Stack spacing={0.5}>
                <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                    {t.settings.llmModel.creditsUnlimited}
                </Typography>
            </Stack>
        );
    }

    const balance = Math.max(credits.balance, 0);
    // Purchased credits are a separate possession and must not be shown
    // inside the plan's allowance: the meter reads "X of 70 left", and
    // someone holding a 100-pack has 170 — a bar that tried to express
    // that would either overflow or claim they had used nothing.
    //
    // So the METER tracks the monthly allowance and the pack gets its
    // own line. The WARNINGS below stay on the total, because the total
    // is what the server actually gates on.
    const purchased = Math.max(credits.purchased_balance ?? 0, 0);
    const monthly = Math.max(balance - purchased, 0);
    // What searches by connected AI apps took this month (MIP-1965): a line of its own,
    // so the spend is not a mystery. Absent from an older server.
    const mcpSearchUsed = Math.max(credits.mcp_search_used ?? 0, 0);
    const used = Math.max(credits.limit - monthly, 0);
    // The bar shows what is LEFT, not what has been spent: full on a
    // fresh month, empty at the cap. It is a fuel gauge, and it drains.
    //
    // This is the reverse of what it did until 2026-08-02, and the
    // constraint the old comment named still holds — every meter in
    // Settings must run the same direction, or one of them gets
    // misread. So `PlanUsageSection`'s quota bars were flipped in the
    // same change; do not invert one of these without the other.
    //
    // A zero limit is 0% rather than 100%: nothing available is not the
    // same as nothing spent.
    const pctRemaining =
        credits.limit > 0 ? Math.max(100 - Math.min((used / credits.limit) * 100, 100), 0) : 0;
    // Two states, not one, mirroring what the server actually does.
    // `empty` is the only one that refuses a request; `low` means the
    // balance can no longer cover a request's quoted maximum, so a long
    // one may be stopped partway. Warning at a PERCENTAGE would be
    // silent through every stop on a 10-credit plan.
    const empty = balance <= 0;
    // Nothing used yet is never "running low": a small allowance can be under one request's
    // maximum while it is still whole.
    const low = !empty && used > 0 && balance < credits.per_request_max;

    return (
        <Stack spacing={1}>
            <Stack
                alignItems="baseline"
                direction="row"
                justifyContent="space-between"
                spacing={1}
            >
                <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                    {fmt(t.settings.llmModel.creditsRemaining, {
                        balance: formatCredits(monthly),
                        limit: formatCredits(credits.limit),
                    })}
                </Typography>
                <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                    {resetLabel}
                </Typography>
            </Stack>

            <LinearProgress
                color={empty ? "warning" : "primary"}
                size="sm"
                sx={{ "--LinearProgress-radius": "6px" }}
                value={pctRemaining}
                aria-label={fmt(t.settings.llmModel.creditsRemaining, {
                    balance: formatCredits(monthly),
                    limit: formatCredits(credits.limit),
                })}
                determinate
            />

            {purchased > 0 && (
                <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                    {fmt(t.settings.llmModel.creditsPurchased, {
                        n: formatCredits(purchased),
                    })}
                </Typography>
            )}

            {mcpSearchUsed > 0 && (
                <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                    {fmt(t.settings.llmModel.creditsMcpSearch, {
                        n: formatCredits(mcpSearchUsed),
                    })}
                </Typography>
            )}

            {(empty || low) && (
                <Typography level="body-xs" sx={{ color: "warning.plainColor" }}>
                    {empty && !canBuyHere()
                        ? t.app.snackbar.limitReachedInApp
                        : fmt(
                              empty
                                  ? t.settings.llmModel.creditsEmptyWarning
                                  : t.settings.llmModel.creditsLowWarning,
                              { when: resetWhen }
                          )}
                </Typography>
            )}

            {!hideUpgradeNote && tier === "free" && canBuyHere() && (
                <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                    {t.settings.llmModel.creditsUpgradeNote}
                </Typography>
            )}
        </Stack>
    );
};

/**
 * The credit block as a full titled section, for the model picker where
 * it replaces the "Today's usage" list.
 */
export const CreditUsageSection = ({ credits, tier }: Props) => {
    const { t } = useTranslation(withSettings);
    return (
        <Box>
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: 0.5 }}>
                <BoltRoundedIcon sx={{ fontSize: 18 }} />
                <Typography level="title-sm">{t.settings.llmModel.creditsHeading}</Typography>
            </Stack>
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {t.settings.llmModel.creditsDescription}
            </Typography>
            <CreditBalance credits={credits} tier={tier} />
        </Box>
    );
};
