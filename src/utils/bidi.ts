import { Locale, RTL_LOCALES } from "../i18n/types";

/** Does the text start, as far as letters go, in a right-to-left script? */
const STARTS_RTL = /^\P{L}*(?=\p{L})[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;

/**
 * Words a person or an AI app wrote, about to be put inside a translated sentence. Written the
 * other way round from the sentence, they are fenced as their own run (first strong isolate), so
 * their full stop or question mark stays at their own end (MIP-4322). Where the words have an
 * element of their own, use `<bdi>` or `dir="auto"` instead.
 */
export const isolateText = (text: string, locale: Locale): string =>
    STARTS_RTL.test(text) === RTL_LOCALES.has(locale) ? text : `\u2068${text}\u2069`;

const LEADING_TASK_ID = /^[A-Z][A-Z0-9]*-\d+ /;

/**
 * The `dir` for a label that may open with a task's id ("ACME-1 title"). The id is always Latin,
 * so `dir="auto"` would lay an Arabic title out left to right: the title decides.
 */
export const labelDirection = (label: string): "ltr" | "rtl" =>
    STARTS_RTL.test(label.replace(LEADING_TASK_ID, "")) ? "rtl" : "ltr";
