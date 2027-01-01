/**
 * MIP-2311: the Home page tells one story (a team workspace; a connected Claude and Genos AI are two
 * ways to put records in), and Ken's two decisions of 2026-11-24 hold on every LP page: the Claude
 * continuity wording is the safe one, and ChatGPT is "planned", never "coming soon".
 * Facts: the fact-check note of MIP-2306 (rows H1, H3, H4, H19-H22, H27-H33).
 */
import { describe, expect, it } from "vitest";

import { connectApp as connectAppEn } from "../i18n/locales/en/connectApp";
import { ja } from "../i18n/locales/ja";
import { CHANGELOG_COPY } from "../lp/copy/changelog";
import { FEATURES_MORE_COPY } from "../lp/copy/featuresMore";
import { HOME_COPY } from "../lp/copy/home";

const text = (v: unknown) => JSON.stringify(v);
// What /home says, with the blocks it moved to the Features page in MIP-4208.
const EN = text([HOME_COPY.en, FEATURES_MORE_COPY.en]);
const JA = text([HOME_COPY.ja, FEATURES_MORE_COPY.ja]);

describe("one Home story", () => {
    it("the hero names the connected Claude and what Genos helps keep", () => {
        expect(HOME_COPY.en.hero.sub).toContain("Work with Claude as usual.");
        expect(HOME_COPY.en.hero.sub).toContain("Genos helps keep");
        expect(HOME_COPY.ja.hero.sub).toContain("Claudeと仕事をするだけ");
        expect(HOME_COPY.ja.hero.sub).toContain("Genosが手伝います");
    });

    it("keeps the rest of the workspace to one line", () => {
        expect(HOME_COPY.en.also.text).toBe("Also inside: team chat, notes and Genos AI.");
    });
});

describe("Claude continuity: the safe wording only", () => {
    it("says a new chat reads the saved note, not the earlier chat", () => {
        const why = HOME_COPY.en.pillars.find((p) => p.key === "why")!;
        expect(why.body).toContain("Claude reads the note with the reason");
        expect(HOME_COPY.ja.pillars.find((p) => p.key === "why")!.body).toContain(
            "ノートを読みます"
        );
    });

    it("never promises to pick up where you left off, or that no prompt is needed", () => {
        expect(EN).not.toMatch(/pick up where|where you left off|No special prompts/i);
        expect(JA).not.toMatch(/続きから|特別な指示がなくても/);
    });
});

describe("ChatGPT is planned, everywhere on the LP", () => {
    // The generic "Coming" label stays for Routines and reply drafts (not ChatGPT).
    const withoutLabel = (c: typeof FEATURES_MORE_COPY.en) => text({ ...c, coming: "" });
    const lp = [
        text(HOME_COPY.en),
        text(HOME_COPY.ja),
        withoutLabel(FEATURES_MORE_COPY.en),
        withoutLabel(FEATURES_MORE_COPY.ja),
        text(CHANGELOG_COPY),
        connectAppEn.chatgptBody,
        (ja as unknown as { settings: { connectedApps: { connect: { chatgptBody: string } } } })
            .settings.connectedApps.connect.chatgptBody,
    ].join("\n");

    it("never says coming soon", () => {
        expect(lp).not.toMatch(/coming soon|近日公開|近日対応|近日対応予定|Coming:/i);
    });

    it("says planned, in both languages, on each page that mentions it", () => {
        expect(HOME_COPY.en.hero.planned).toBe("ChatGPT is planned.");
        expect(HOME_COPY.ja.hero.planned).toBe("ChatGPTは対応予定です。");
        expect(FEATURES_MORE_COPY.en.mcp.clients[1].state).toBe("Planned");
        expect(FEATURES_MORE_COPY.ja.mcp.clients[1].state).toBe("対応予定");
        expect(HOME_COPY.en.hero.note).toContain("ChatGPT is planned");
        expect(HOME_COPY.ja.hero.note).toContain("ChatGPTは対応予定");
        expect(CHANGELOG_COPY.en.roadmap.at(-1)?.text).toContain("ChatGPT is planned");
        expect(CHANGELOG_COPY.ja.roadmap.at(-1)?.text).toContain("ChatGPT は対応予定");
        expect(CHANGELOG_COPY.en.statusLabel.coming).toBe("Planned");
        expect(CHANGELOG_COPY.ja.statusLabel.coming).toBe("予定");
        expect(connectAppEn.chatgptBody).toMatch(/^Planned:/);
    });
});

// The Genos AI, MCP and catch-up blocks are on the Features page since MIP-4208.
describe("approval, reading and language are scoped to what is true", () => {
    it("approval is Genos AI's; a connected app writes at once with its granted access", () => {
        expect(FEATURES_MORE_COPY.en.receipts.sub).toContain(
            "it changes nothing until you approve"
        );
        expect(FEATURES_MORE_COPY.en.mcp.points[2]).toContain(
            "writes at once with the access you gave it"
        );
        expect(FEATURES_MORE_COPY.ja.mcp.points[2]).toContain("承認なしですぐに書き込みます");
        expect(FEATURES_MORE_COPY.en.receipts.connected).toContain("Apps you connect yourself");
        expect(FEATURES_MORE_COPY.ja.receipts.connected).toContain(
            "あなたが許可した範囲で動きます"
        );
        expect(EN).not.toContain("Genos's own assistant changes nothing until you say yes");
    });

    it("Genos AI reads what you can access, not all chats", () => {
        expect(FEATURES_MORE_COPY.en.receipts.sub).toContain(
            "searches the chats, tasks, notes and to-dos you already have access to"
        );
        expect(FEATURES_MORE_COPY.ja.receipts.sub).toContain(
            "あなたが閲覧できるチャット・タスク・ノート・ToDo"
        );
        expect(EN).not.toContain("the way a colleague would");
        expect(JA).not.toContain("同僚のように");
    });

    it("answer language follows the interface language unless you ask", () => {
        expect(FEATURES_MORE_COPY.en.receipts.points[2]).toContain("in your interface language");
        expect(FEATURES_MORE_COPY.ja.receipts.points[2]).toContain("表示言語で回答します");
        expect(EN).not.toContain("in the language you ask in");
        expect(JA).not.toContain("質問した言語で回答");
    });

    it("the catch-up needs a connected AI app, importance is mostly activity, credits not cost", () => {
        const points = FEATURES_MORE_COPY.en.secretary.points.map((p) => p.text).join(" | ");
        expect(points).toContain("Ask your connected AI app to catch you up");
        expect(points).toContain("priority fields are only a hint");
        expect(points).toContain("AI credits used");
        expect(points).not.toContain("AI cost");
        expect(FEATURES_MORE_COPY.en.secretary.sub).not.toContain("never write a status report");
        expect(FEATURES_MORE_COPY.ja.secretary.points[0].text).toContain("接続したAIアプリ");
        expect(FEATURES_MORE_COPY.ja.secretary.points[2].text).toContain("AIクレジット");
    });

    it("the plan answer says what each plan adds, in both languages", () => {
        expect(EN).toContain("Core and up add Genos AI actions");
        expect(EN).toContain("Pro and up add multi-task plans");
        expect(JA).toContain("Core以上でGenos AIによる変更");
        expect(JA).toContain("Pro以上で複数タスクの計画");
    });

    it("the demo and the example are labelled for what they are", () => {
        expect(HOME_COPY.en.questions.items.at(-1)?.a).toContain("in English or Japanese");
        expect(HOME_COPY.ja.questions.items.at(-1)?.a).toContain("日本語または英語");
        expect(FEATURES_MORE_COPY.en.line.label).toContain("(example)");
        expect(FEATURES_MORE_COPY.ja.line.label).toContain("（例）");
    });
});
