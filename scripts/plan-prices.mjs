// Reads the public plan prices for the static copy of /plans (MIP-3430).
//
// It never throws and never waits long: the price line is left out rather than failing the
// build, because the same build deploys the site.
const CURRENCIES = ["usd", "jpy"];

/**
 * `GET <base>/billing/plans/` once per currency. Resolves to `{ prices, why }`: `prices` is null
 * when either read failed, and `why` then says what happened.
 */
export const fetchPlanPrices = async (base, { timeoutMs = 10_000, fetchImpl = fetch } = {}) => {
    if (!/^https?:\/\//.test(base ?? "")) {
        return { prices: null, why: "VITE_API_BASE_URL is not set" };
    }
    try {
        const entries = await Promise.all(
            CURRENCIES.map(async (currency) => {
                const url = `${base.replace(/\/+$/, "")}/billing/plans/?currency=${currency}`;
                const res = await fetchImpl(url, {
                    headers: { "User-Agent": "genos-frontend-build/1.0" },
                    signal: AbortSignal.timeout(timeoutMs),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return [currency, await res.json()];
            })
        );
        return { prices: Object.fromEntries(entries), why: "" };
    } catch (error) {
        const cause = error?.cause?.code ?? error?.cause?.message;
        const why = String(error?.message ?? error);
        return { prices: null, why: cause ? `${why}: ${cause}` : why };
    }
};
