// Matches the canonical GitHub PR URL: https://github.com/<owner>/<repo>/pull/<number>
// Used both for live validation in the task-edit form and for resolving
// the stored URL into API path segments at view time, so only names GitHub
// itself could have are taken. Same rule as the backend's `parse_pr_url` and
// `is_valid_repo_ref` (genos-api `services/github_webhooks.py`).
const PR_URL_RE =
    /^https:\/\/github\.com\/([A-Za-z0-9_-]{1,39})\/([A-Za-z0-9_.-]{1,100})\/pull\/(\d{1,9})\/?$/;

export interface PrRef {
    owner: string;
    repo: string;
    number: number;
}

export const parsePrUrl = (url: string | null | undefined): PrRef | null => {
    if (!url) return null;
    const m = url.match(PR_URL_RE);
    if (!m || m[2] === "." || m[2] === "..") return null;
    return { owner: m[1], repo: m[2], number: Number(m[3]) };
};
