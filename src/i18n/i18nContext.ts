import { createContext, useContext } from "react";

import { en } from "./locales/en";
import { Locale, Messages } from "./types";

/**
 * Centralized i18n layer. Mirrors the manual `ja` / `en` `Copy` pattern that
 * already exists in `src/lp/LandingPage.tsx`, but lifts it app-wide as a typed
 * context.
 *
 * Consumers call `useTranslation()` and access strings via nested-object
 * notation (`t.tasks.modal.deleteTitle`) — full TypeScript autocompletion,
 * refactor-safe, dead-code-detectable. Path-string lookups are intentionally
 * NOT supported; they would defeat the type system.
 *
 * For non-React contexts (service errors, websocket handlers) use the
 * standalone `getMessages()` helper.
 *
 * Non-English dictionaries are `DeepPartial<Messages>` — missing keys
 * deep-merge-fall-back to the English value so translators can ship
 * incrementally without breaking the build. They are also lazy-loaded
 * (`localeLoaders.ts`); main.tsx awaits the initial one before mounting, so
 * the first render already has the right catalog and no user sees English
 * flash past.
 */

interface I18nContextValue<M extends Messages = Messages> {
    t: M;
    locale: Locale;
    setLocale: (l: Locale) => void;
}

export const I18nContext = createContext<I18nContextValue | null>(null);

const STUB: I18nContextValue = { t: en, locale: "en", setLocale: () => {} };

/** The strings of a section are asked for by name: `useTranslation(withTasks)` (`./sections`). */
export function useTranslation(): I18nContextValue;
export function useTranslation<A extends Messages>(first: (m: Messages) => A): I18nContextValue<A>;
export function useTranslation<A extends Messages, B extends A>(
    first: (m: Messages) => A,
    second: (m: A) => B
): I18nContextValue<B>;
export function useTranslation<A extends Messages, B extends A, C extends B>(
    first: (m: Messages) => A,
    second: (m: A) => B,
    third: (m: B) => C
): I18nContextValue<C>;
export function useTranslation(...sections: Array<(m: Messages) => Messages>): I18nContextValue {
    // Provider not mounted (e.g. consumed before App tree, or in a stripped
    // test render): a stable English stub so callers don't crash.
    const context = useContext(I18nContext) ?? STUB;
    if (!sections.length) return context;
    return { ...context, t: sections.reduce((messages, add) => add(messages), context.t) };
}
