import { deepMerge, DeepPartial, Messages } from "../types";

/**
 * A part of the catalog that is NOT in the entry chunk (MIP-2716).
 *
 * The module that declares a section imports its English strings statically, and
 * every reader imports that module. So the bundler puts the strings with the
 * screens that read them, and they are there before such a screen can draw: no
 * request to wait for in code, no state in which a key is missing.
 *
 * `Messages` does not have the section's keys, so a reader that forgets to ask
 * for the section fails the type check instead of showing an empty string.
 *
 *     const { t } = useTranslation(withTasks);   // t.tasks is complete
 *     withTasks(getMessages()).tasks             // outside React
 *
 * Add one only for strings no module on the boot path reads: a static import
 * from there puts them back in the entry, and the bundle guard counts them.
 */
export const createSection = <K extends string, V extends Record<string, unknown>>(
    key: K,
    english: V
) => {
    // One result per catalog, so `t` keeps its identity between renders.
    const extended = new WeakMap<Messages, unknown>();

    return <M extends Messages>(messages: M): M & Record<K, V> => {
        const cached = extended.get(messages);
        if (cached) return cached as M & Record<K, V>;
        // What the catalog already holds under the key (the English core, or a
        // locale's translations) goes over the English strings.
        const loaded = (messages as Record<string, unknown>)[key] as DeepPartial<V> | undefined;
        const result = { ...messages, [key]: deepMerge(english, loaded) } as M & Record<K, V>;
        extended.set(messages, result);
        return result;
    };
};
