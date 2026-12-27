/**
 * `/terms` — the interim Terms of Service (MIP-1843),, always routed (no build flag).
 *
 * Three halves. (1) The text: the same 15 articles in Japanese and English,
 * in the same order, with the same number of clauses; no sentence that names
 * ChatGPT, OpenAI or the Secretary; no liability cap, indemnity or arbitration
 * clause (those are for counsel: see termsContent.ts); no open 【placeholder】.
 * (2) The route, the footer link and the sitemap entry exist with no env set.
 * (3) The page renders both languages for a visitor with no auth context.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTACT_EMAIL } from "../lp/kit/links";
import { LpShell } from "../lp/kit/LpShell";
import {
    IN_FORCE_ON_EN,
    IN_FORCE_ON_JA,
    PUBLISHED_ON_EN,
    PUBLISHED_ON_JA,
} from "../lp/reportTextsDates";
import { buildSitemapXml } from "../lp/seo/sitemap";
import {
    TERMS_ARTICLE_IDS,
    TERMS_ARTICLES,
    TERMS_BEFORE,
    TERMS_INTERIM_NOTICE,
    TERMS_INTRO_JA,
    TERMS_STATUS,
} from "../lp/termsContent";
import TermsPage from "../lp/TermsPage";

const JAPANESE = /[぀-ヿ一-鿿]/;

/** Every clause text, both languages, for the content guards. */
const allClauses = () =>
    TERMS_ARTICLES.flatMap((a) => [a.ja.heading, ...a.ja.items, a.en.heading, ...a.en.items]);

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("interim terms: text structure", () => {
    it("has 15 articles with ids article-1 … article-15, in order", () => {
        expect(TERMS_ARTICLE_IDS).toEqual(
            Array.from({ length: 15 }, (_, i) => `article-${i + 1}`)
        );
    });

    it("has the same clauses, in the same order and number, in Japanese and English", () => {
        for (const article of TERMS_ARTICLES) {
            expect(article.ja.items.length, `${article.id} clause count`).toBe(
                article.en.items.length
            );
            expect(article.ja.items.length, `${article.id} has clauses`).toBeGreaterThan(0);
        }
    });

    it("keeps Japanese in the ja blocks and no Japanese in the en blocks", () => {
        for (const article of TERMS_ARTICLES) {
            for (const item of article.ja.items) expect(item).toMatch(JAPANESE);
            expect(article.ja.heading).toMatch(JAPANESE);
            for (const item of article.en.items) expect(item).not.toMatch(JAPANESE);
            expect(article.en.heading).not.toMatch(JAPANESE);
        }
    });

    it("has no empty clause and no open placeholder 【…】", () => {
        for (const text of allClauses()) {
            expect(text.trim().length).toBeGreaterThan(0);
            expect(text).not.toContain("【");
            expect(text).not.toContain("】");
        }
    });

    it("never names ChatGPT, OpenAI or the Secretary (those belong to other documents)", () => {
        for (const text of allClauses()) {
            expect(text).not.toMatch(/chatgpt|openai|gpt|secretary|秘書/i);
        }
    });

    it("leaves out a liability cap, indemnity, arbitration and companies as customers", () => {
        for (const text of allClauses()) {
            expect(text).not.toMatch(/liabilit|indemn|arbitra|仲裁|損害賠償|賠償|法人のお客様/i);
        }
    });

    it("keeps the operator and the contact address the other pages show", () => {
        const body = [TERMS_INTRO_JA, ...TERMS_ARTICLES.flatMap((a) => a.ja.items)].join("\n");
        expect(body).toContain("Genos（個人事業主）");
        expect(body).toContain("特定商取引法に基づく表記");
        expect(CONTACT_EMAIL).toBe("genos.support@genosai.dev");
    });

    it("forbids recording a call without the other participants' consent (Article 4)", () => {
        const article = TERMS_ARTICLES.find((a) => a.id === "article-4");
        expect(article?.ja.items).toContain("他の参加者の同意なく、通話を録音・録画する行為。");
        expect(article?.en.items).toContain(
            "Recording a call (audio or video) without the other participants' consent."
        );
    });

    it("is marked interim while the flag is set to interim", () => {
        expect(TERMS_STATUS).toBe("interim");
        expect(TERMS_INTERIM_NOTICE.ja.length).toBeGreaterThan(0);
        expect(TERMS_INTERIM_NOTICE.en.length).toBeGreaterThan(0);
    });
});

/** The approved Article 6 clauses about published skills (MIP-3713), word for word. */
const PUBLISHED_SKILLS_JA = [
    "利用者がスキルを Genos Hub に公開した場合、Genos にサインインしているすべての利用者は、そのスキルを閲覧し、実行し、コピーし、そのコピーを変更できます。公開した利用者は、これを無償で許諾します。スキルの権利は、公開した利用者に残ります。",
    "公開できるのは、自分で書いたスキル、又は共有する権限のあるスキルだけです。個人情報、パスワードや APIキーなどの秘密情報、第4条に反する内容を含めないでください。",
    "公開はいつでも中止できます。ほかの利用者がすでに作成したコピーは、その利用者の手元に残り、引き続き利用できます。",
    "当社は、本規約又は法令に違反するおそれのあるスキルや、報告のあったスキルを非表示にし、又は公開を停止することがあります。その場合は、公開した利用者に理由をお知らせします。",
    "当社は、公開されたスキルのすべての版を確認するものではありません。実行する前に内容を確かめ、承認する操作は自分の判断と責任で選んでください。",
];
const PUBLISHED_SKILLS_EN = [
    "If you publish a skill to the Genos Hub, everyone signed in to Genos can read it, run it, copy it and change their copy. You allow this free of charge. You keep your rights in the skill.",
    "Publish only a skill you wrote or may share. Do not put personal data, secrets such as passwords or API keys, or anything Article 4 forbids in it.",
    "You can stop sharing it at any time. Copies others already made stay with them, and they may go on using them.",
    "We may hide a published skill, or stop it being shared, when it may break these Terms or the law or when it has been reported. We tell the author why.",
    "We do not check every version of every published skill. Read a skill before you run it, and approve its actions at your own judgement and responsibility.",
];

describe("Article 6: published skills (MIP-3713)", () => {
    const article6 = () => TERMS_ARTICLES.find((a) => a.id === "article-6")!;

    it("adds the approved clauses after the sentence about your content, in both languages", () => {
        // After the two about the check before sending and reported content (MIP-3634).
        expect(article6().ja.items.slice(3)).toEqual(PUBLISHED_SKILLS_JA);
        expect(article6().en.items.slice(3)).toEqual(PUBLISHED_SKILLS_EN);
        expect(article6().ja.items[0]).toMatch(/ユーザーコンテンツ/);
        expect(article6().en.items[0]).toMatch(/your content/);
    });
});

describe("the dates of the terms", () => {
    it("shows the effective date and the date of the last change, in both languages", () => {
        render(
            <MemoryRouter>
                <TermsPage />
            </MemoryRouter>
        );
        const text = screen.getByRole("main").textContent ?? "";
        expect(text).toContain("施行日：2026年11月21日");
        expect(text).toContain(`最終改定日：${PUBLISHED_ON_JA}`);
        expect(text).toContain("Effective date: November 21, 2026");
        expect(text).toContain(`Last changed: ${PUBLISHED_ON_EN}`);
        expect(text).not.toMatch(/予定|planned for/);
    });
});

describe("reports, blocks and the community rules (MIP-3634)", () => {
    const show = () =>
        render(
            <MemoryRouter>
                <TermsPage />
            </MemoryRouter>
        );
    const items = (n: number) => TERMS_ARTICLES[n - 1].ja.items;

    it("gives at least 14 days between the change and the day it takes effect", () => {
        const days =
            (Date.parse(`${IN_FORCE_ON_EN} UTC`) - Date.parse(`${PUBLISHED_ON_EN} UTC`)) /
            86_400_000;
        expect(days).toBeGreaterThanOrEqual(14);
    });

    it("writes each date the same in Japanese and English", () => {
        const iso = (ja: string) =>
            ja.replace(/(\d+)年(\d+)月(\d+)日/, (_, y, m, d) => `${y}-${+m}-${+d}`);
        const day = (en: string) => {
            const at = new Date(`${en} UTC`);
            return `${at.getUTCFullYear()}-${at.getUTCMonth() + 1}-${at.getUTCDate()}`;
        };
        expect(iso(PUBLISHED_ON_JA)).toBe(day(PUBLISHED_ON_EN));
        expect(iso(IN_FORCE_ON_JA)).toBe(day(IN_FORCE_ON_EN));
    });

    it("says at the top when the change takes effect, and shows the wording until then", () => {
        show();
        const notice = screen.getByTestId("terms-change-notice");
        expect(notice).toHaveTextContent(IN_FORCE_ON_JA);
        expect(notice).toHaveTextContent(IN_FORCE_ON_EN);
        const before = screen.getByTestId("terms-before");
        expect(before.querySelectorAll("li")).toHaveLength(TERMS_BEFORE.length);
        // What is listed there is really gone from the text.
        const now = TERMS_ARTICLES.flatMap((a) => a.ja.items);
        for (const { ja } of TERMS_BEFORE) expect(now).not.toContain(ja.split("：")[1]);
    });

    it("links the community rules from Article 4 in both languages, and from the bottom", () => {
        show();
        const article4 = screen
            .getAllByTestId("terms-article")
            .find((s) => s.dataset.article === "article-4")!;
        const links = within(article4).getAllByRole("link");
        expect(links.map((a) => a.textContent)).toEqual(["コミュニティルール", "Community Rules"]);
        for (const a of links) expect(a).toHaveAttribute("href", "/community-rules");
        expect(document.querySelectorAll('main a[href="/community-rules"]')).toHaveLength(3);
    });

    it("keeps what was agreed before: recording, suspension and the end of a plan", () => {
        expect(items(4)).toHaveLength(11);
        expect(items(13)).toHaveLength(9);
        expect(items(13)[5]).toContain("利用の停止又はアカウントの削除");
        expect(items(13)[7]).toContain("アカウントをいつでも削除できます");
        expect(items(13)[8]).toContain("無料プランになります");
    });

    it("promises 24 hours as an aim only", () => {
        expect(items(13)[1]).toContain("24時間以内に対応することを目標とします");
        expect(TERMS_ARTICLES[12].en.items[1]).toContain("aims to answer within 24 hours");
    });
});

describe("interim terms: always on, no build flag (MIP-1903)", () => {
    it("always links /terms from the footer, with the legal notice beside it", () => {
        vi.stubEnv("VITE_SHOW_TERMS_PAGE", "");
        render(
            <MemoryRouter>
                <LpShell active={null}>{() => <p>body</p>}</LpShell>
            </MemoryRouter>
        );
        expect(document.querySelector('a[href="/terms"]')).not.toBeNull();
        expect(document.querySelector('a[href="/legal"]')).not.toBeNull();
    });

    it("lists /terms in the sitemap", () => {
        expect(buildSitemapXml([])).toContain("https://genosai.dev/terms");
    });

    it("mounts the /terms route in main.tsx with no env set", () => {
        vi.stubEnv("VITE_SHOW_TERMS_PAGE", "");
        const main = readFileSync(resolve(__dirname, "../main.tsx"), "utf8");
        expect(main).toMatch(/path="\/terms"/);
        expect(main).not.toContain("VITE_SHOW_TERMS_PAGE");
    });
});

describe("TermsPage", () => {
    it("renders all 15 articles in Japanese and English for a visitor with no auth context", () => {
        render(
            <MemoryRouter>
                <TermsPage />
            </MemoryRouter>
        );
        const articles = screen.getAllByTestId("terms-article");
        expect(articles.length).toBe(15);
        for (const section of articles) {
            const id = section.getAttribute("data-article") ?? "";
            const ja = section.querySelector('ol[lang="ja"]');
            const en = section.querySelector('ol[lang="en"]');
            expect(ja, `${id} ja list`).not.toBeNull();
            expect(en, `${id} en list`).not.toBeNull();
            const article = TERMS_ARTICLES.find((a) => a.id === id);
            expect(ja?.querySelectorAll("li").length).toBe(article?.ja.items.length);
            expect(en?.querySelectorAll("li").length).toBe(article?.en.items.length);
        }
    });

    it("links the Privacy Policy and the Legal Notice from the bottom of the page", () => {
        render(
            <MemoryRouter>
                <TermsPage />
            </MemoryRouter>
        );
        const main = screen.getByRole("main");
        expect(
            within(main)
                .getByRole("link", { name: /プライバシーポリシー/ })
                .getAttribute("href")
        ).toBe("/privacy");
        expect(
            within(main)
                .getByRole("link", { name: /特定商取引法/ })
                .getAttribute("href")
        ).toBe("/legal");
    });
});
