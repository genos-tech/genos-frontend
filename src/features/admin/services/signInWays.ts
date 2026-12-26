import { fmt, type Messages } from "../../../i18n";

type OAuthCopy = Messages["admin"]["auth"]["oauth"];

// The order a sentence names them in. The password comes last: "your email and password or
// Google" could be read as needing two things.
const WAYS = ["google", "github", "apple", "email"] as const;

// The Japanese and Chinese templates set a Latin name off with spaces. Between two of their own
// characters a space is a mistake, and which it is depends on the name that was put in. No
// lookbehind: older Safari cannot load a file that has one.
const SPACE_IN_CJK =
    /([\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]) (?=[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef])/g;

/**
 * The sentence naming every way back into an account after a refused sign-in (MIP-3550). `primary`
 * is how the account was made; `also` is a comma-separated list of other providers that work, sent
 * by newer APIs. Both come from the address bar, so only known names are ever said, and only a
 * provider can be added. Null when `primary` is not a known way.
 */
export const signInInstead = (
    copy: OAuthCopy,
    primary: string | null,
    also: string | null
): string | null => {
    if (!WAYS.some((way) => way === primary)) return null;
    const added = (also ?? "").split(",");
    const [first, second, third] = WAYS.filter(
        // Apple is never an added way: no other account is joined to it.
        (way) => way === primary || (way !== "email" && way !== "apple" && added.includes(way))
    ).map((way) => copy.methods[way]);
    const sentence = third
        ? fmt(copy.useOneOfThree, { first, second, third })
        : second
          ? fmt(copy.useOneOfTwo, { first, second })
          : fmt(copy.useAnotherMethod, { method: first });
    return sentence.replace(SPACE_IN_CJK, "$1");
};
