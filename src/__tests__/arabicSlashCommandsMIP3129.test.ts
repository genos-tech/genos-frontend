/**
 * MIP-3129: in an Arabic sentence the bidi algorithm draws the leading slash of a
 * command at its far end ("mcp/"). Every such token in the `ar` catalog sits in a
 * left-to-right isolate (U+2066 ... U+2069).
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";

const ISOLATED = /⁦[^⁦⁩]*⁩/g;
/** A `/word` that starts a token: not part of a URL, `owner/repo` or a closing tag. */
const LEADING_SLASH = /(?<![A-Za-z0-9_.:<>/-])\/[A-Za-z]/;
/** Rendered with a `<bdi>` around the path instead (ModalImportTasksCsv). */
const HANDLED_IN_CODE = ["tasks.importCsv.jiraJsonHelp"];

const strings = (node: unknown, path: string[] = []): [string, string][] => {
    if (typeof node === "string") return [[path.join("."), node]];
    if (!node || typeof node !== "object") return [];
    return Object.entries(node).flatMap(([key, value]) => strings(value, [...path, key]));
};

describe("Arabic slash commands (MIP-3129)", () => {
    const all = strings(ar);

    it("keeps every slash command in a left-to-right isolate", () => {
        const loose = all
            .filter(([key]) => !HANDLED_IN_CODE.includes(key))
            .filter(([, text]) => LEADING_SLASH.test(text.replace(ISOLATED, "")))
            .map(([key]) => key);
        expect(loose).toEqual([]);
    });

    it("closes every isolate it opens", () => {
        const unbalanced = all
            .filter(([, text]) => /[⁦⁩]/.test(text.replace(ISOLATED, "")))
            .map(([key]) => key);
        expect(unbalanced).toEqual([]);
    });
});
