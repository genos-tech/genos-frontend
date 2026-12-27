import { Chip, Divider, Stack, Typography } from "@mui/joy";

import { BaseAvatar } from "../../../components/ui/avatars/BaseAvatar";
import { fmt, useTranslation } from "../../../i18n";
import { purplePalette } from "../../../theme/purplePalette";
import { g, rem } from "../../../theme/tokens";
import type { PrDetailResponse } from "../services/prTypes";
import { deriveCiState, derivePrState, type CiState, type PrState } from "../utils/prState";
import { PrStateIcon } from "./PrStateIcon";

// "5 minutes ago" / "2 hours ago" / "3 days ago" — no extra dep,
// good enough for a tooltip subtitle.
type RelativeUnit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";

const relativeAgo = (iso: string, t: ReturnType<typeof useTranslation>["t"]): string => {
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return iso;
    const secs = Math.max(1, Math.floor((Date.now() - then) / 1000));
    const units: [number, RelativeUnit][] = [
        [60, "second"],
        [60, "minute"],
        [24, "hour"],
        [7, "day"],
        [4.345, "week"],
        [12, "month"],
        [Number.POSITIVE_INFINITY, "year"],
    ];
    let value = secs;
    let label: RelativeUnit = "second";
    for (const [factor, unit] of units) {
        if (value < factor) {
            label = unit;
            break;
        }
        value = value / factor;
        label = unit;
    }
    const rounded = Math.max(1, Math.floor(value));
    const unitKey =
        `${label}${rounded === 1 ? "" : "s"}` as keyof typeof t.integrations.pullRequest.hover.units;
    // The unit word may carry its own plural (Arabic: dual for 2, singular noun for 11+),
    // so it is formatted with the count first.
    return fmt(t.integrations.pullRequest.hover.ago, {
        count: rounded,
        unit: fmt(t.integrations.pullRequest.hover.units[unitKey], { count: rounded }),
    });
};

// Chip ink + fill per state, from the mode-aware roles: GitHub's own greens and reds are
// too dim on the dark card to read as text (the icon takes the same ink).
const PR_CHIP: Record<PrState, { color: string; bg: string }> = {
    open: { color: g.success.text, bg: g.success.subtle },
    merged: { color: g.accent.text, bg: g.accent.subtle },
    closed: { color: g.danger.text, bg: g.danger.subtle },
    draft: { color: g.text.secondary, bg: g.hover },
};
const CI_CHIP: Record<Exclude<CiState, "none">, { color: string; bg: string }> = {
    passing: PR_CHIP.open,
    failing: PR_CHIP.closed,
    pending: { color: g.warning.text, bg: g.warning.subtle },
};

const prStateLabel = (state: PrState, t: ReturnType<typeof useTranslation>["t"]): string =>
    t.integrations.pullRequest.state[state];

const ciStateLabel = (state: CiState, t: ReturnType<typeof useTranslation>["t"]): string =>
    t.integrations.pullRequest.ci[state];

// A PR whose payload says none of merged / draft / open / closed gets no state chip:
// `derivePrState` falls back to "closed", and a wrong "Closed" is worse than no chip.
const hasKnownState = (pull: PrDetailResponse["pull"]): boolean =>
    pull.merged === true ||
    pull.draft === true ||
    pull.state === "open" ||
    pull.state === "closed";

interface Props {
    payload: PrDetailResponse;
    isDark: boolean;
    // When the calling surface doesn't already show the PR title /
    // repo path (e.g. the table's PR column where the cell is just an
    // icon), set this to render them at the top of the tooltip. The
    // full LinkedPrCard already shows those in its visible card, so
    // it omits the header to avoid duplication.
    includeHeader?: boolean;
}

// Rich hover content for a PR: author, branch, stats, opened/updated
// dates. Rendered inside Tooltip's `title` prop. Colors flow through
// `purplePalette` so the panel matches menus/popovers elsewhere instead
// of Joy's stock white-on-black solid tooltip.
export const PrHoverDetails = ({ payload, isDark, includeHeader = false }: Props) => {
    const { t } = useTranslation();
    const { pull } = payload;
    const palette = isDark ? purplePalette.dark : purplePalette.light;

    const author = pull.user?.login;
    const avatar = pull.user?.avatar_url;
    const headRef = pull.head?.ref;
    const baseRef = pull.base?.ref;
    const adds = pull.additions;
    const dels = pull.deletions;
    const changed = pull.changed_files;
    const commits = pull.commits;
    const comments = (pull.comments ?? 0) + (pull.review_comments ?? 0);

    const prState = hasKnownState(pull) ? derivePrState(pull) : null;
    // "No CI" is the absence of a signal, not a status: only say CI when something ran.
    const ci = deriveCiState(payload.combined_status, payload.check_runs);

    return (
        <Stack
            spacing={0.75}
            sx={{
                minWidth: 260,
                p: 1.25,
                // Solid surface (vs `menuBg`'s translucent dark) so the
                // tooltip body has clear contrast against the dark task
                // panel sitting behind the popper. `surfaceSolid` is the
                // palette's most opaque card surface.
                bgcolor: palette.surfaceSolid,
                border: `1px solid ${palette.menuBorder}`,
                borderRadius: "10px",
                boxShadow: palette.shadow,
            }}
        >
            {(prState != null || ci !== "none") && (
                <Stack alignItems="center" direction="row" spacing={0.5} sx={{ flexWrap: "wrap" }}>
                    {prState != null && (
                        <Chip
                            size="sm"
                            variant="soft"
                            startDecorator={
                                <PrStateIcon
                                    color={PR_CHIP[prState].color}
                                    size={12}
                                    state={prState}
                                />
                            }
                            sx={{
                                backgroundColor: PR_CHIP[prState].bg,
                                color: PR_CHIP[prState].color,
                                fontWeight: 600,
                            }}
                        >
                            {prStateLabel(prState, t)}
                        </Chip>
                    )}
                    {ci !== "none" && (
                        <Chip
                            size="sm"
                            variant="soft"
                            sx={{
                                backgroundColor: CI_CHIP[ci].bg,
                                color: CI_CHIP[ci].color,
                                fontWeight: 500,
                            }}
                        >
                            {ciStateLabel(ci, t)}
                        </Chip>
                    )}
                </Stack>
            )}

            {includeHeader && (
                <Stack spacing={0.25}>
                    <Typography
                        level="body-sm"
                        sx={{ color: palette.text, fontWeight: 600, lineHeight: 1.3 }}
                    >
                        {pull.title}
                    </Typography>
                    <Typography level="body-xs" sx={{ color: palette.textMuted }}>
                        {pull.base.repo.full_name} #{pull.number}
                    </Typography>
                </Stack>
            )}

            {author && (
                <Stack alignItems="center" direction="row" spacing={1}>
                    {avatar && <BaseAvatar size="xs" src={avatar} />}
                    <Typography level="body-xs" sx={{ color: palette.text }}>
                        {fmt(t.integrations.pullRequest.hover.openedBy, {
                            author,
                            when: relativeAgo(pull.created_at, t),
                        })}
                    </Typography>
                </Stack>
            )}

            {(headRef || baseRef) && (
                <Typography
                    level="body-xs"
                    sx={{
                        color: palette.text,
                        fontFamily:
                            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                        fontSize: rem(11),
                    }}
                >
                    {headRef ?? "?"} → {baseRef ?? "?"}
                </Typography>
            )}

            <Divider sx={{ borderColor: palette.divider }} />

            <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap" }}>
                {commits != null && (
                    <Typography level="body-xs" sx={{ color: palette.text }}>
                        {fmt(t.integrations.pullRequest.hover.commits, { count: commits })}
                    </Typography>
                )}
                {(adds != null || dels != null) && (
                    <Typography level="body-xs" sx={{ color: palette.text }}>
                        {/* Diff +/- colors are functional, not branded —
                            keep GitHub's canonical green/red but pick
                            the shade that's readable on each theme. */}
                        <span style={{ color: isDark ? "#7ee787" : "#1a7f37" }}>+{adds ?? 0}</span>{" "}
                        <span style={{ color: isDark ? "#ffa198" : "#cf222e" }}>−{dels ?? 0}</span>
                        {changed != null
                            ? ` · ${fmt(t.integrations.pullRequest.hover.files, {
                                  count: changed,
                              })}`
                            : ""}
                    </Typography>
                )}
                {comments > 0 && (
                    <Typography level="body-xs" sx={{ color: palette.text }}>
                        {fmt(t.integrations.pullRequest.hover.comments, { count: comments })}
                    </Typography>
                )}
            </Stack>

            <Typography level="body-xs" sx={{ color: palette.textMuted }}>
                {fmt(t.integrations.pullRequest.hover.updated, {
                    when: relativeAgo(pull.updated_at, t),
                })}
            </Typography>
        </Stack>
    );
};
