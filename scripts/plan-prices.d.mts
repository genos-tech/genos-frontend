import type { PlanPrices } from "../src/lp/seo/priceLine";

export declare const fetchPlanPrices: (
    base: string | undefined,
    options?: { timeoutMs?: number; fetchImpl?: typeof fetch }
) => Promise<{ prices: PlanPrices | null; why: string }>;
