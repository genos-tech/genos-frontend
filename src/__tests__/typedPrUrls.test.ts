import { describe, expect, it } from "vitest";

import { parsePrUrl } from "../features/integrations/utils/parsePrUrl";
import { noteTypedPrUrls, wasTypedHere } from "../features/integrations/utils/typedPrUrls";

const pr = (n: number) => `https://github.com/acme/app/pull/${n}`;
const block = (...parts: string[]) => ({
    type: "paragraph",
    content: parts.map((text) => ({ type: "text", text, styles: {} })),
    children: [],
});

describe("noteTypedPrUrls", () => {
    it("keeps the addresses an edit added, per task", () => {
        noteTypedPrUrls(1, [
            { type: "update", block: block("see ", pr(1)), prevBlock: block("see ") },
        ]);
        noteTypedPrUrls(1, [{ type: "insert", block: block(pr(2)) }]);
        expect([1, 2, 3].map((n) => wasTypedHere(1, pr(n)))).toEqual([true, true, false]);
        expect(wasTypedHere(2, pr(1))).toBe(false);
        expect(wasTypedHere(undefined, pr(1))).toBe(false);
    });

    it("leaves out an address that was there before the edit", () => {
        // Words added beside it, the block split in two, the block moved.
        noteTypedPrUrls(3, [
            { type: "update", block: block(pr(1), " more"), prevBlock: block(pr(1)) },
        ]);
        noteTypedPrUrls(3, [
            { type: "update", block: block("a"), prevBlock: block("a ", pr(2)) },
            { type: "insert", block: block(pr(2)) },
        ]);
        noteTypedPrUrls(3, [
            { type: "delete", block: block(pr(3)) },
            { type: "insert", block: block(pr(3)) },
        ]);
        expect([1, 2, 3].map((n) => wasTypedHere(3, pr(n)))).toEqual([false, false, false]);
    });
});

describe("parsePrUrl", () => {
    it("reads a pull request address", () => {
        expect(parsePrUrl("https://github.com/acme-inc/rocket.js_2/pull/42/")).toEqual({
            owner: "acme-inc",
            repo: "rocket.js_2",
            number: 42,
        });
    });

    it.each([
        "https://github.com/acme/rocket#/pull/1",
        "https://github.com/acme/rocket?x=1/pull/1",
        "https://github.com/acme/rocket%2Fhooks/pull/1",
        "https://github.com/acme/rocket\\x/pull/1",
        "https://github.com/acme/../pull/1",
        "https://github.com/acme/./pull/1",
        "https://github.com/../rocket/pull/1",
        "https://github.com/acme/rocket name/pull/1",
        "https://github.com/acme/rocket/pull/1234567890",
        "https://github.com/acme/rocket/issues/1",
    ])("takes only names GitHub can have: %s", (url) => {
        expect(parsePrUrl(url)).toBeNull();
    });
});
