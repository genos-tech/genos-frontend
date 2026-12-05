import { ReactNode, useCallback, useEffect, useRef, useState } from "react";

import {
    DEFAULT_QUICK_REACTIONS,
    QUICK_REACTION_SLOTS,
    QuickReactionsPreferenceContext,
    readPreference,
    STORAGE_KEY,
} from "./quickReactionsState";
import { onPreferenceSynced, pushPreference } from "./syncedPreferences";

export const QuickReactionsPreferenceProvider = ({ children }: { children: ReactNode }) => {
    const [emojis, setEmojis] = useState<string[]>(readPreference);

    // Only the user's own change goes to the account (MIP-2763).
    const changed = useRef(false);
    useEffect(() => onPreferenceSynced(STORAGE_KEY, () => setEmojis(readPreference())), []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(emojis));
            if (changed.current) pushPreference(STORAGE_KEY);
            changed.current = false;
        } catch {
            // Private mode / quota — ignore, the in-memory value still applies.
        }
    }, [emojis]);

    const setEmojiAt = useCallback((index: number, emoji: string) => {
        if (index < 0 || index >= QUICK_REACTION_SLOTS || !emoji) return;
        changed.current = true;
        setEmojis((prev) => {
            const next = [...prev];
            next[index] = emoji;
            return next;
        });
    }, []);

    const reset = useCallback(() => {
        changed.current = true;
        setEmojis([...DEFAULT_QUICK_REACTIONS]);
    }, []);

    return (
        <QuickReactionsPreferenceContext.Provider value={{ emojis, setEmojiAt, reset }}>
            {children}
        </QuickReactionsPreferenceContext.Provider>
    );
};
