import { useEffect, useState } from "react";

import { useCurrencyPreference } from "../hooks/common/useCurrencyPreference";
import {
    fetchPublicBillingPlans,
    type BillingPlans,
    type PlanPrice,
} from "../services/billingApi";
import { formatPrice } from "../utils/currency";
import { OFFER_COPY } from "./copy/offer";
import type { Lang } from "./lpLang";

/** "$10" and "1,200円": the price as the sentence says it, without ".00". */
const spokenPrice = (price: PlanPrice, lang: Lang): string | null => {
    if (price.amount == null) return null;
    if (lang === "ja" && price.currency.toLowerCase() === "jpy") {
        return `${price.amount.toLocaleString("ja-JP")}円`;
    }
    return formatPrice(price, lang === "ja" ? "ja-JP" : "en-US")?.replace(/\.00$/, "") ?? null;
};

/** The offer as one line, or null: no answer, or the offer is off, means no number and no promise. */
export const offerLine = (plans: BillingPlans | null, lang: Lang): string | null => {
    if (plans?.first_month_offer !== true) return null;
    const copy = OFFER_COPY[lang];
    const price = plans.tiers?.find((tier) => tier.tier === "core")?.price;
    const said = price?.interval === "month" ? spokenPrice(price, lang) : null;
    return said ? `${copy.free}${copy.between}${copy.then(said)}` : copy.free;
};

/** `offerLine` of the public plans answer, in the currency the plans page would show. */
export function useOfferLine(lang: Lang): string | null {
    const { currency } = useCurrencyPreference();
    const [plans, setPlans] = useState<BillingPlans | null>(null);

    useEffect(() => {
        let cancelled = false;
        void fetchPublicBillingPlans(currency).then((res) => {
            if (!cancelled) setPlans(res);
        });
        return () => {
            cancelled = true;
        };
    }, [currency]);

    return offerLine(plans, lang);
}
