import { rewriteCitations } from "../agentQA/citationUtils";

/** An answer of the assistant as plain words, for the quote in a report: without the marks that
 *  name its sources and without markdown signs. */
export const plainAnswer = (answer: string): string =>
    rewriteCitations(answer, new Map())
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/^\s{0,3}(?:#{1,6}|>)\s+/gm, "")
        .replace(/\*\*|__|`/g, "")
        .trim();
