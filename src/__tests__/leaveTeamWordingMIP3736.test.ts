// MIP-3736: the leave-team dialog, Settings > Your teams, the remove-member dialog and the manual say
// that direct chats with people still sharing a team stay, right after the sentence about losing access.
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { en } from "../i18n/locales/en";
// English settings screens are a file of their own, loaded when Settings opens.
import { settings as enSettings } from "../i18n/locales/en/settings";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import manualEn from "../manual/manual.en.json";
import manualJa from "../manual/manual.ja.json";

// The same about somebody else, in the dialog a manager gets before removing a member.
const REMOVED = {
    en: "Direct chats with people they still share a team with stay.",
    ja: "引き続き同じチームに所属している相手とのダイレクトメッセージは残ります。",
    zh: "与仍和该成员在同一团队的人之间的私信会保留。",
    es: "Los mensajes directos con personas con las que siga compartiendo un equipo se conservan.",
    fr: "Les messages directs avec les personnes avec lesquelles il lui reste une équipe en commun sont conservés.",
    hi: "जिन लोगों के साथ वे अब भी किसी टीम में हैं, उनके साथ उनके डायरेक्ट मेसेज बने रहेंगे।",
    ar: "تبقى رسائله المباشرة مع الأشخاص الذين ما زال يشاركهم فريقًا.",
};

const LANGUAGES = { en, ja, zh, es, fr, hi, ar };

// The first sentence, about losing access, ends at the first full stop of its script.
const afterFirstSentence = (text: string) => text.slice(text.search(/[.。।]/) + 1).trimStart();

const SENTENCES = {
    en: "Direct chats with people you still share a team with stay.",
    ja: "引き続き同じチームに所属している相手とのダイレクトメッセージは残ります。",
    zh: "与仍和你在同一团队的人之间的私信会保留。",
    es: "Los mensajes directos con personas con las que sigas compartiendo un equipo se conservan.",
    fr: "Les messages directs avec les personnes dont vous partagez encore une équipe sont conservés.",
    hi: "जिन लोगों के साथ आप अब भी किसी टीम में हैं, उनके साथ आपके डायरेक्ट मेसेज बने रहेंगे।",
    ar: "تبقى الرسائل المباشرة مع الأشخاص الذين ما زلت تشاركهم فريقًا.",
};

describe("leave-team wording (MIP-3736)", () => {
    it.each(Object.entries({ en, ja, zh, es, fr, hi, ar }))("dialog, %s", (language, messages) => {
        const text = messages.common?.leaveConfirm?.teamDescription ?? "";
        const sentence = SENTENCES[language as keyof typeof SENTENCES];
        // Second of three sentences: after losing access, before re-joining.
        const at = text.indexOf(sentence);
        expect(at).toBeGreaterThan(0);
        // Languages that space their sentences keep a space before it.
        if (language !== "ja" && language !== "zh") expect(text[at - 1]).toBe(" ");
        expect(at + sentence.length).toBeLessThan(text.length);
    });

    it.each([
        ["en", manualEn, "You lose access to that team's chats, projects and notes."],
        [
            "ja",
            manualJa,
            "そのチームのチャット、プロジェクト、ノートにはアクセスできなくなります。",
        ],
    ] as const)("manual, %s", (language, manual, before) => {
        const teams = manual.topics.find((topic) => topic.id === "teams");
        const gap = language === "en" ? " " : "";
        expect(teams?.markdown).toContain(before + gap + SENTENCES[language]);
    });

    it.each(Object.entries(LANGUAGES))("Settings > Your teams, %s", (language, messages) => {
        const settings = language === "en" ? enSettings : messages.settings;
        const text = (settings as typeof enSettings).account.teamsDescription;
        const sentence = SENTENCES[language as keyof typeof SENTENCES];
        expect(afterFirstSentence(text).startsWith(sentence)).toBe(true);
    });

    it.each(Object.entries(LANGUAGES))("remove-member dialog, %s", (language, messages) => {
        const text = messages.common?.memberRemoval?.bodyTeam ?? "";
        const sentence = REMOVED[language as keyof typeof REMOVED];
        expect(afterFirstSentence(text).startsWith(sentence)).toBe(true);
    });
});
