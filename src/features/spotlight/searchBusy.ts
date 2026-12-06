// A search the API refused because too many are running (MIP-2905): 503 with
// `{"error": "search_busy"}`. It is worth asking once more; no other failure is.

import axios from "axios";

// The API says `Retry-After: 1`. A browser only shows that header to a
// cross-origin page when the server exposes it, so 1 s is also the default.
const DEFAULT_DELAY_MS = 1000;
const MAX_DELAY_MS = 5000;

/** How long to wait before the one retry, or null when this failure gets none. */
export const searchBusyDelayMs = (error: unknown): number | null => {
    if (!axios.isAxiosError(error) || error.response?.status !== 503) return null;
    if ((error.response.data as { error?: unknown } | undefined)?.error !== "search_busy") {
        return null;
    }
    const seconds = Number(error.response.headers?.["retry-after"]);
    return Number.isFinite(seconds) && seconds > 0
        ? Math.min(seconds * 1000, MAX_DELAY_MS)
        : DEFAULT_DELAY_MS;
};
