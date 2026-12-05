import { useMemo, useSyncExternalStore } from "react";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";

import { useTranslation, type Locale } from "../../../i18n";
import { getTeamEmojiSnapshot, subscribeTeamEmoji } from "../../../services/teamEmojiStore";

// Thin wrapper that pairs the emoji-mart data set with the picker
// component. Kept in its own module so that the parent EmojiPicker can
// `React.lazy(() => import("./EmojiPickerInner"))` and pull both
// dependencies (~80 kB gzipped combined) on demand rather than shipping
// them in the main app bundle. Without this split they ended up in the
// startup chunk because every chat / task surface that *could* show the
// picker eagerly imported the picker component.

// emoji-mart's own wording ("Search", the category names, ...) for the app's
// language. One chunk per language, fetched when a picker opens in it. English is
// built into emoji-mart. Without `i18n`, emoji-mart would fetch other languages
// from a CDN.
const PICKER_WORDING: Record<Exclude<Locale, "en">, () => Promise<{ default: unknown }>> = {
    ar: () => import("@emoji-mart/data/i18n/ar.json"),
    es: () => import("@emoji-mart/data/i18n/es.json"),
    fr: () => import("@emoji-mart/data/i18n/fr.json"),
    hi: () => import("@emoji-mart/data/i18n/hi.json"),
    ja: () => import("@emoji-mart/data/i18n/ja.json"),
    zh: () => import("@emoji-mart/data/i18n/zh.json"),
};

const loadPickerWording = (locale: Exclude<Locale, "en">) => async () => {
    try {
        return (await PICKER_WORDING[locale]()).default;
    } catch {
        // A chunk that cannot load must not leave the picker empty.
        return (await import("@emoji-mart/data/i18n/en.json")).default;
    }
};

type Props = {
    theme: "light" | "dark";
    // For a custom (team) emoji, emoji-mart supplies `id` + `src` and
    // NO `native` — EmojiPicker's flattener turns that into ":id:".
    onEmojiSelect: (emoji: { native?: string; id?: string; src?: string }) => void;
    // Composers want the "Team Emoji" category; the user-status pickers
    // opt out (customStatus is a plain string rendered in places that
    // can't resolve shortcodes).
    includeCustom?: boolean;
};

export const EmojiPickerInner = ({ theme, onEmojiSelect, includeCustom = true }: Props) => {
    const teamEmoji = useSyncExternalStore(subscribeTeamEmoji, getTeamEmojiSnapshot);
    const { t, locale } = useTranslation();

    // emoji-mart 5.x custom-category shape. The Picker re-runs its init
    // on every mount and re-merges this array, so a picker opened after
    // an upload shows the new emoji without any manual invalidation.
    const custom = useMemo(() => {
        if (!includeCustom || teamEmoji.length === 0) return undefined;
        return [
            {
                id: "team",
                name: t.common.editor.teamEmojiGroup,
                emojis: teamEmoji.map((e) => ({
                    id: e.name,
                    name: e.name,
                    keywords: e.name.split(/[_+-]+/).filter(Boolean),
                    skins: [{ src: e.url }],
                })),
            },
        ];
    }, [includeCustom, t.common.editor.teamEmojiGroup, teamEmoji]);

    // The picker reads `i18n` when it is created, so a language change remounts it.
    return (
        <Picker
            key={locale}
            custom={custom}
            data={data}
            i18n={locale === "en" ? undefined : loadPickerWording(locale)}
            theme={theme}
            onEmojiSelect={onEmojiSelect}
        />
    );
};

export default EmojiPickerInner;
