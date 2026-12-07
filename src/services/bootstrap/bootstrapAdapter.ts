/**
 * A page load asks the API for about twenty small settings and lists. This answers the first request
 * of each from ONE `GET /api/v2/bootstrap/` (MIP-2720).
 *
 * It sits below axios, so no caller changes. Each answer is used once, and only in the first seconds
 * of the page: every later request (a refresh, a retry, a reload after a write) goes to its own
 * endpoint. So does anything the bootstrap did not answer, including everything when it fails or the
 * API is older than it.
 */
import axios, { AxiosAdapter, AxiosResponse } from "axios";

/** After this long from the first covered request, nothing is answered from the bootstrap. */
export const BOOTSTRAP_TTL_MS = 10_000;
/** A slower bootstrap is given up on: every covered request is waiting for it. */
const BOOTSTRAP_TIMEOUT_MS = 5_000;
/** Writes the app makes on its own that change nothing the bootstrap holds. */
const HARMLESS_WRITES =
    /\/(user\/presence\/heartbeat|user\/signin\/refresh|user\/push-subscriptions|task\/recent\/open|client-perf)\/$/;

/** The paths worth waiting for the bootstrap for; the server may answer fewer. */
const COVERED_PATHS = new Set([
    "/api/v2/user/me/",
    "/api/v2/runtime-config/",
    "/api/v2/user/preferences/spotlight-web-search/",
    "/api/v2/user/preferences/timezone/",
    "/api/v2/user/preferences/ui-settings/",
    "/api/v2/user/preferences/language/",
    "/api/v2/user/notification-preferences/",
    "/api/v2/team/exist/",
    "/api/v2/team/getMyTeams/",
    "/api/v2/mention-group/",
    "/api/v2/todo/groups/",
    "/api/v2/todo/categories/",
    "/api/v2/todo/reminders/",
    "/api/v2/todo/schedules/",
    "/api/v2/milestone/favorite/list/",
    "/api/v2/sprint/config/",
    "/api/v3/personal-tags/",
    "/api/v3/pins/",
    "/api/v3/flags/",
    "/api/v3/reminders/",
]);

interface Part {
    url: string;
    data: unknown;
}

const toUrl = (url: string) => new URL(url, window.location.origin);

/** Path plus sorted query, so parameter order does not matter. */
const keyOf = (url: URL) => {
    const query = new URLSearchParams(url.search);
    query.sort();
    return `${url.pathname}?${query}`;
};

export const createBootstrapAdapter = (real: AxiosAdapter): AxiosAdapter => {
    let parts: Promise<Map<string, unknown>> | null = null;
    let startedAt = 0;
    let owner: unknown = null;
    let written = false;

    const load = async (url: URL, token: unknown) => {
        const query: Record<string, string> = {};
        const teamId = localStorage.getItem("teamId");
        if (teamId) query.team_id = teamId;
        const projectId = window.location.pathname.match(/\/project\/(\d+)/)?.[1];
        if (projectId) query.project_id = projectId;
        try {
            const res = await axios.create({ adapter: real }).get<{
                parts: Part[];
            }>(`${url.origin}/api/v2/bootstrap/`, { params: query, headers: { Authorization: String(token) }, timeout: BOOTSTRAP_TIMEOUT_MS });
            return new Map(res.data.parts.map((p) => [keyOf(toUrl(p.url)), p.data]));
        } catch {
            return new Map<string, unknown>();
        }
    };

    return async (config) => {
        if (parts && Date.now() - startedAt > BOOTSTRAP_TTL_MS) return real(config);
        const url = toUrl(axios.getUri(config));
        const method = (config.method ?? "get").toLowerCase();
        if (method !== "get") {
            // Any write may change a list read through another path, so a read asked for after
            // it goes to its endpoint. A read already waiting was asked before the write and
            // keeps its answer: sending it again would race the write just the same.
            if (parts && !HARMLESS_WRITES.test(url.pathname)) written = true;
            return real(config);
        }
        const token = config.headers?.Authorization;
        if (written || !token || !COVERED_PATHS.has(url.pathname)) return real(config);
        if (!parts) {
            startedAt = Date.now();
            owner = token;
            parts = load(url, token);
        }
        // Sign-out does not reload the page: another token never gets these answers.
        if (token !== owner) return real(config);
        // An aborted request does not wait; the real adapter rejects it as cancelled.
        const aborted = new Promise<null>((resolve) => {
            config.signal?.addEventListener?.("abort", () => resolve(null));
        });
        const map = await Promise.race([parts, aborted]);
        if (!map || config.signal?.aborted) return real(config);
        const key = keyOf(url);
        if (!map.has(key)) return real(config);
        const data = map.get(key);
        map.delete(key);
        return {
            data,
            status: 200,
            statusText: "OK",
            headers: {},
            config,
            request: {},
        } satisfies AxiosResponse;
    };
};

/** Call once, before anything makes an axios instance (instances copy the defaults). */
export const installBootstrapAdapter = () => {
    axios.defaults.adapter = createBootstrapAdapter(axios.getAdapter(axios.defaults.adapter));
};
