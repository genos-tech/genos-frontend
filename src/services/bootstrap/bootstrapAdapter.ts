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

/**
 * A read asked before anything was ready to want it (`primeGet`, MIP-3743): the next same GET with
 * the same token gets its answer. Like the bootstrap's: once, not after a write, not when old. A
 * failed one answers nothing, so the caller asks itself and handles the failure as always.
 */
interface Early {
    token: string;
    at: number;
    answer: Promise<{ data: unknown } | null>;
}

const early = new Map<string, Early>();
let realAdapter: AxiosAdapter | null = null;

export const primeGet = (path: string, token: string): void => {
    if (!realAdapter) return;
    const authorization = `Bearer ${token}`;
    // The address `authApi` would ask.
    const api = axios.create({
        adapter: realAdapter,
        baseURL: import.meta.env.VITE_API_BASE_URL,
        headers: { Authorization: authorization },
        timeout: BOOTSTRAP_TTL_MS,
    });
    early.set(keyOf(toUrl(api.getUri({ url: path }))), {
        token: authorization,
        at: Date.now(),
        answer: api.get(path).then(
            (res) => ({ data: res.data }),
            () => null
        ),
    });
};

let held = false;

/** While the workspace is held back for the Mac app (MIP-3779) nothing is batched: the bootstrap
 *  would bring the workspace's lists to a page that shows none of it. */
export const holdBootstrap = (on: boolean): void => {
    held = on;
};

export const createBootstrapAdapter = (real: AxiosAdapter): AxiosAdapter => {
    let parts: Promise<Map<string, unknown>> | null = null;
    let startedAt = 0;
    let owner: unknown = null;
    let written = false;
    realAdapter = real;
    early.clear();

    const answered = (data: unknown, config: Parameters<AxiosAdapter>[0]): AxiosResponse => ({
        data,
        status: 200,
        statusText: "OK",
        headers: {},
        config,
        request: {},
    });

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
        const bootOver = parts !== null && Date.now() - startedAt > BOOTSTRAP_TTL_MS;
        if (bootOver && early.size === 0) return real(config);
        const url = toUrl(axios.getUri(config));
        const method = (config.method ?? "get").toLowerCase();
        if (method !== "get") {
            // Any write may change a list read through another path, so a read asked for after
            // it goes to its endpoint. A read already waiting was asked before the write and
            // keeps its answer: sending it again would race the write just the same.
            if (!HARMLESS_WRITES.test(url.pathname)) {
                early.clear();
                if (parts) written = true;
            }
            return real(config);
        }
        const token = config.headers?.Authorization;
        const primed = early.get(keyOf(url));
        if (primed && token === primed.token) {
            early.delete(keyOf(url));
            if (Date.now() - primed.at <= BOOTSTRAP_TTL_MS) {
                const got = await Promise.race([primed.answer, whenAborted(config)]);
                if (got && !config.signal?.aborted) return answered(got.data, config);
                return real(config);
            }
        }
        if (bootOver || written || held || !token || !COVERED_PATHS.has(url.pathname)) {
            return real(config);
        }
        if (!parts) {
            startedAt = Date.now();
            owner = token;
            parts = load(url, token);
        }
        // Sign-out does not reload the page: another token never gets these answers.
        if (token !== owner) return real(config);
        const map = await Promise.race([parts, whenAborted(config)]);
        if (!map || config.signal?.aborted) return real(config);
        const key = keyOf(url);
        if (!map.has(key)) return real(config);
        const data = map.get(key);
        map.delete(key);
        return answered(data, config);
    };
};

/** An aborted request does not wait; the real adapter rejects it as cancelled. */
const whenAborted = (config: Parameters<AxiosAdapter>[0]) =>
    new Promise<null>((resolve) => {
        config.signal?.addEventListener?.("abort", () => resolve(null));
    });

/** Call once, before anything makes an axios instance (instances copy the defaults). */
export const installBootstrapAdapter = () => {
    axios.defaults.adapter = createBootstrapAdapter(axios.getAdapter(axios.defaults.adapter));
};
