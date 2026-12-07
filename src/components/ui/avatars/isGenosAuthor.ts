/**
 * The author of an automatic comment (MIP-2025): the PR-merge note, a status reason, a
 * review request, a merge-readiness nudge. genos-api writes these with no sender, as it does
 * every system-authored row. A real deleted account keeps its (anonymised) user row and id,
 * so a missing id is Genos, never "Deleted user".
 */
export const isGenosAuthor = (userId: string | number | null | undefined): boolean =>
    userId == null || userId === "";
