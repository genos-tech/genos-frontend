import type { Lang } from "../lpLang";

/**
 * The free first month and what follows it, as Ken approved the words (2027-01-01, MIP-4208).
 * Shown only while the public plans answer says `first_month_offer` (`useOfferLine`); the price
 * comes from the same answer, so no number is typed here.
 */
export const OFFER_COPY: Record<
    Lang,
    { free: string; then: (price: string) => string; between: string }
> = {
    en: {
        free: "Claude connection free for 30 days, no card.",
        then: (price) => `After that, Core is ${price} a month.`,
        between: " ",
    },
    ja: {
        free: "Claudeとの接続は30日間無料、カード不要。",
        then: (price) => `その後は月${price}。`,
        between: "",
    },
};
