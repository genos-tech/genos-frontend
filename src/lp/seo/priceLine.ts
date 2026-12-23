/**
 * The price line of the static copy of /plans (MIP-3430).
 *
 * The page asks the server for its prices when it runs, so its static text had none and a reader
 * without JavaScript could not answer "what does Genos cost?". The build reads the same public
 * list (scripts/plan-prices.mjs) and writes this line. Anything unexpected leaves it out: no
 * price is better than a wrong one. It is as old as the last deploy.
 *
 * Paid plans are per person: a team is billed its price times its active members.
 */
import type { BillingPlans } from "../../services/billingApi";
import { formatPrice } from "../../utils/currency";
import type { SeoLang } from "./head";

export interface PlanPrices {
    usd: BillingPlans;
    jpy: BillingPlans;
}

const PAID = [
    ["core", "Core"],
    ["pro", "Pro"],
    ["max", "Max"],
] as const;

/** "Core $10.00, Pro $20.00, Max $40.00", or null unless all three are monthly prices. */
const paidList = (plans: BillingPlans, currency: string, lang: SeoLang): string | null => {
    if (!plans?.billing_enabled) return null;
    const parts: string[] = [];
    for (const [id, name] of PAID) {
        const price = plans.tiers?.find((t) => t.tier === id)?.price;
        if (!price?.amount || price.interval !== "month") return null;
        if (price.currency.toLowerCase() !== currency) return null;
        parts.push(`${name} ${formatPrice(price, lang)}`);
    }
    return parts.join(lang === "ja" ? "、" : ", ");
};

/** The line for one language, with that reader's own currency first. */
export const priceLine = (prices: PlanPrices | null | undefined, lang: SeoLang): string | null => {
    if (!prices) return null;
    const usd = paidList(prices.usd, "usd", lang);
    const jpy = paidList(prices.jpy, "jpy", lang);
    if (!usd || !jpy) return null;
    return lang === "ja"
        ? `1人あたりの月額: ${jpy}（税込）。日本以外では米ドル表示で ${usd}。Free プランは無料です。Enterprise はお問い合わせください。`
        : `Price per person per month: ${usd}. In Japan: ${jpy}, tax included. The Free plan costs nothing. Enterprise: contact us.`;
};
