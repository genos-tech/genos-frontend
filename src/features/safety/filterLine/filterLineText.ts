import { fmt, getMessages } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import type { FilterLineState } from "./filterLineStore";

/** A long address is cut: the line says what was found, the box still holds all of it. */
const FOUND_SHOWN = 60;

export const shownFound = (found: string): string =>
    found.length > FOUND_SHOWN ? `${found.slice(0, FOUND_SHOWN)}…` : found;

export type FilterLineCopy = ReturnType<typeof withSafety>["safety"]["filterLine"];

/** "Not sent: a known scam link", without what was found. */
export const filterSentence = (copy: FilterLineCopy, { refusal, action }: FilterLineState) =>
    fmt({ send: copy.sent, save: copy.saved, add: copy.added }[action], {
        reason: copy[refusal.kind],
    });

/** The whole line as one string, for a place that has no box of its own to put it under. */
export const filterLineText = (line: FilterLineState): string => {
    const copy = withSafety(getMessages()).safety.filterLine;
    const sentence = filterSentence(copy, line);
    return line.refusal.found
        ? `${sentence} ${fmt(copy.quoted, { found: shownFound(line.refusal.found) })}`
        : sentence;
};
