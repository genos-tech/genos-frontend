/**
 * What /home may and may not say (MIP-1611; the message of MIP-4208).
 *
 * Layout is not testable here (jsdom measures nothing); the page is checked by eye at 1440 and
 * 390 px, light and dark, in both languages. These pin the rules a later edit could break
 * silently: a banned word creeping back, the approved words changing, the main button leaving
 * sign-up, a free month or a price named while the server does not offer one, and the blocks that
 * moved to the Features page going missing.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FEATURES_MORE_COPY } from "../lp/copy/featuresMore";
import { HOME_COPY } from "../lp/copy/home";
import FeaturesPage from "../lp/FeaturesPage";
import { CLIPS, HERO_FILM, ONE_JOB_FILM } from "../lp/kit/clips";
import { SIGNUP_URL } from "../lp/kit/links";
import LandingPage from "../lp/LandingPage";
import { fetchPublicBillingPlans, type BillingPlans } from "../services/billingApi";

vi.mock("../services/billingApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/billingApi")>()),
    fetchPublicBillingPlans: vi.fn(),
}));

const LANGS = ["en", "ja"] as const;

const setLanguage = (value: string) =>
    vi.spyOn(navigator, "language", "get").mockReturnValue(value);

const plans = (first_month_offer: boolean, currency = "usd", amount: number | null = 1000) =>
    ({
        billing_enabled: true,
        first_month_offer,
        tiers: [{ tier: "core", price: { amount, currency, interval: "month" } }],
    }) as unknown as BillingPlans;

beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/home");
    // No answer unless a test gives one.
    vi.mocked(fetchPublicBillingPlans).mockResolvedValue(null);
});
afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

const renderHome = (lang: (typeof LANGS)[number]) => {
    setLanguage(lang === "ja" ? "ja-JP" : "en-US");
    return render(
        <MemoryRouter>
            <LandingPage />
        </MemoryRouter>
    );
};

const heroNote = (container: HTMLElement) =>
    container.querySelector(".lp-hero__copy .lp-small")?.textContent;

/** What the page must not say, in both languages. */
const BANNED: Array<[string, RegExp]> = [
    ["Secretary", /secretary|秘書/i],
    ["MCP-native", /MCP[- ]?native|MCPネイティブ/i],
    ["AI memory", /AI memory|AIメモリ|AIのメモリ/i],
    ["always", /\balways\b|常に|いつも(?!どおり)/i],
    ["everything", /\beverything\b|すべて(?!見る)|全て/i],
    ["automatic", /automatic|自動/i],
    // Said only when the server says so (`offerLine`), never by the page's own words.
    ["the free first month", /first month|free month|最初の1か月|初月|1か月無料/i],
    ["a data-safety claim", /data safety|data-safety|データの安全|データ安全/i],
    ["team sharing", /team sharing|チーム共有|チームで共有/i],
    ["one place", /\bone place\b|ひとつの場所|1つの場所/i],
    ["another AI app works", /Cursor|Copilot|Gemini|Claude and ChatGPT|ClaudeやChatGPT/i],
];

const banned = (text: string) => BANNED.filter(([, re]) => re.test(text)).map(([name]) => name);

describe("/home says what Ken approved on 2027-01-01, and nothing ruled out", () => {
    // The audience cards are older lines, outside these rules since MIP-1611 (the students
    // card says "in one place").
    it.each(LANGS)("%s: the copy says nothing ruled out", (lang) => {
        const { audiences: _audiences, ...checked } = HOME_COPY[lang];
        expect(banned(JSON.stringify(checked))).toEqual([]);
    });

    it.each(LANGS)("%s: nor does the rendered page, footer aside", (lang) => {
        const { container } = renderHome(lang);
        const sections = [...container.querySelectorAll("main section")].filter(
            (el) => el.id !== "for"
        );
        const text = sections.map((el) => el.textContent).join(" ");
        expect(text.length).toBeGreaterThan(500);
        expect(banned(text)).toEqual([]);
    });

    it("the approved words, word for word", () => {
        const en = HOME_COPY.en;
        expect([en.hero.title, en.hero.sub, en.hero.primary, en.hero.secondary]).toEqual([
            "Your work organizes itself.",
            // "without the manual management" waits for the recording check (MIP-4200).
            "Work with Claude as usual. Genos helps keep your tasks, progress and decisions organized, without the manual management.",
            "Start free",
            "Try the demo",
        ]);
        // Ken, 2027-01-01: the headline is said with the setup it was checked with.
        expect(en.hero.tested).toBe("Tested most with Claude Code and the Genos plugin.");
        expect(en.how.title).toBe("Connect once. Then work as usual.");
        expect(en.how.steps.map((s) => `${s.title} ${s.body}`)).toEqual([
            "Ask Claude as usual. Plan, research, build. You don't open Genos.",
            "It writes things down. Tasks, progress, and decisions with the reason.",
            "Look when you want. See what happened and what needs you. Edit or delete any of it.",
        ]);
        expect(en.pillars.map((p) => `${p.title}: ${p.body}`)).toEqual([
            "Less to manage: Fewer tickets to write, fewer statuses to update. Claude records the work while it works.",
            "See where things stand: What is done, what is moving and what needs you, on one page.",
            "Know why, weeks later: Ask in a new chat why you decided something. Claude reads the note with the reason.",
        ]);
        expect(en.record.title).toBe("Don't leave your work in AI's memory alone.");
        expect(en.record.points.map((p) => `${p.lead} ${p.text}`)).toEqual([
            "You can open it. Tasks, comments and notes, not a copy of your chats with Claude.",
            "You can change it. Edit or delete anything Claude wrote. You see what came from Claude.",
            "You decide what it may do. Deleting is off unless you allow it. Disconnect in Settings at any time.",
        ]);
        expect(`${en.also.text} ${en.also.link}`).toBe(
            "Also inside: team chat, notes and Genos AI. See all features"
        );

        const ja = HOME_COPY.ja;
        expect([ja.hero.title, ja.hero.sub, ja.hero.primary, ja.hero.secondary]).toEqual([
            "仕事が、ひとりでに整理されていく。",
            "いつもどおりClaudeと仕事をするだけ。タスク、進み具合、決めたことの整理を、Genosが手伝います。自分の手で管理しなくても大丈夫です。",
            "無料で始める",
            "デモを試す",
        ]);
        expect(ja.how.steps.map((s) => s.title)).toEqual([
            "いつもどおり、Claudeに頼む",
            "Claudeが書き残す",
            "見たいときに見る",
        ]);
        expect(ja.pillars.map((p) => p.title)).toEqual([
            "管理の手間が減る",
            "いまの状況が分かる",
            "数週間後でも、理由が分かる",
        ]);
        expect(ja.record.title).toBe("仕事を、AIの記憶だけに残さない。");
        expect(ja.record.points.map((p) => p.lead)).toEqual([
            "開いて読める",
            "直せる",
            "できることは、あなたが決める",
        ]);
    });

    it.each(LANGS)("%s: one sentence can be swapped without touching the rest", (lang) => {
        const source = readFileSync(join(__dirname, "..", "lp", "copy", "home.ts"), "utf8");
        const claim =
            lang === "en"
                ? "without the manual management"
                : "自分の手で管理しなくても大丈夫です。";
        expect(source).toContain(`    ${lang}: "${claim}",`);
        expect(HOME_COPY[lang].meta.description).toBe(HOME_COPY[lang].hero.sub);
    });

    it.each(LANGS)("%s: Start free goes to sign-up, and the demo stays", (lang) => {
        const { container } = renderHome(lang);
        const hero = container.querySelector(".lp-hero") as HTMLElement;
        const buttons = [...hero.querySelectorAll("a.lp-btn")];
        expect(buttons.map((a) => a.textContent)).toEqual([
            HOME_COPY[lang].hero.primary,
            HOME_COPY[lang].hero.secondary,
        ]);
        expect(buttons[0].getAttribute("href")).toContain(SIGNUP_URL);
        expect(buttons[1].getAttribute("href")).toContain("/signin");
        // The header's button leads the same way on this page.
        expect(hero.textContent).toContain(HOME_COPY[lang].hero.tested);
        const header = container.querySelector("a[data-cta='nav_signup']");
        expect(header?.getAttribute("href")).toContain(SIGNUP_URL);
    });

    it.each(LANGS)(
        "%s: the hero shows the film's still first, and offers the whole film",
        (lang) => {
            const { container } = renderHome(lang);
            const img = container.querySelector(".lp-hero img") as HTMLImageElement;
            expect(img.getAttribute("src")).toBe("/lp/clips/hero-loop.webp");
            expect(img.getAttribute("fetchpriority")).toBe("high");
            expect(img.getAttribute("alt")).toBe(CLIPS["hero-loop"][lang]);
            expect(container.querySelector(".lp-hero .lp-film-btn")).not.toBeNull();
            const hero = container.querySelector(".lp-hero") as HTMLElement;
            expect(hero.textContent).not.toMatch(/watch a real session|実際のセッション/i);
            expect(hero.querySelector(".lp-transcript, .lp-msg")).toBeNull();
        }
    );

    it("the blocks in their order, and no others", () => {
        const { container } = renderHome("en");
        const ids = [...container.querySelectorAll("main section[id]")].map((el) => el.id);
        expect(ids).toEqual([
            "how",
            "one-job",
            "idea",
            "record",
            "team",
            "also",
            "questions",
            "for",
        ]);
    });

    it.each(LANGS)("%s: two films, each with a button that says which (MIP-4202)", (lang) => {
        const { container } = renderHome(lang);
        const names = [...container.querySelectorAll(".lp-film-btn")].map((el) =>
            el.getAttribute("aria-label")
        );
        expect(names).toHaveLength(2);
        expect(names[0]).toContain(HERO_FILM.title[lang]);
        expect(names[1]).toContain(ONE_JOB_FILM.title[lang]);
        const section = container.querySelector("#one-job") as HTMLElement;
        expect(section.querySelector("h2")?.textContent).toBe(HOME_COPY[lang].oneJob.title);
        // Below the first screen: its still waits until it is near.
        expect(section.querySelector("img")?.getAttribute("fetchpriority")).not.toBe("high");
    });

    it("three steps and three pillars, each pillar with a picture of the real app", () => {
        const { container } = renderHome("en");
        expect(container.querySelectorAll("#how .lp-how__step")).toHaveLength(3);
        const rows = [...container.querySelectorAll("#idea .lp-split")];
        expect(rows).toHaveLength(3);
        for (const row of rows) expect(row.querySelector("img")).not.toBeNull();
        // Below the first screen nothing loads early.
        for (const img of container.querySelectorAll("#idea img")) {
            expect(img.getAttribute("fetchpriority")).not.toBe("high");
            expect(img.getAttribute("width")).toBeTruthy();
            expect(img.getAttribute("height")).toBeTruthy();
        }
    });

    it.each(LANGS)("%s: says what works today, what is planned and what is kept", (lang) => {
        const copy = HOME_COPY[lang];
        expect(copy.hero.note).toContain(
            lang === "ja" ? "ChatGPTは対応予定" : "ChatGPT is planned"
        );
        // MIP-2310: the no-transcript claim is scoped to Claude / outside apps; Genos AI
        // conversations ARE stored (and deletable).
        const [kept] = copy.questions.items;
        expect(kept.a).toMatch(
            lang === "ja"
                ? /外部アプリとの会話の記録そのものは保存しません/
                : /does not keep a transcript of your conversations with Claude/
        );
        expect(kept.a).toMatch(
            lang === "ja"
                ? /Genos AIとの会話は.*保存され、削除もできます/
                : /Genos AI.* are saved so you can return to them, and you can delete them/
        );
        // The "only you" answer is scoped to the activity record, names what is shared,
        // and does not let Genos AI answers read as covered by it.
        const only = copy.questions.items.find((i) => /^(Who can see|Genosが記録)/.test(i.q))!;
        expect(only.a).toMatch(
            lang === "ja"
                ? /Genos AIの回答は別に保存され/
                : /Genos AI answers are saved separately/
        );
        expect(only.a).toMatch(lang === "ja" ? /共有の記録/ : /shared records/);
        expect(copy.questions.items.map((i) => i.a).join(" ")).not.toMatch(/full text|全文/);
        // Connecting needs Core (connectApp.plan): the steps and the FAQ both say so.
        expect(copy.how.plan).toMatch(/Core/);
        expect(copy.questions.items.some((item) => /Core/.test(item.a))).toBe(true);
        expect(copy.integrations.items).toHaveLength(2);
    });

    it.each(LANGS)("%s: one FAQ, with what it costs", (lang) => {
        const { container } = renderHome(lang);
        const asked = [...container.querySelectorAll("#questions summary")].map(
            (el) => el.textContent
        );
        expect(asked).toEqual(HOME_COPY[lang].questions.items.map((item) => item.q));
        expect(asked).toHaveLength(7);
        expect(asked).toContain(lang === "ja" ? "料金はいくらですか？" : "What does it cost?");
        expect(container.querySelector("#questions a[href='/plans']")).not.toBeNull();
        expect(JSON.stringify(HOME_COPY.en.questions)).not.toMatch(
            /MCP client|Slack|Notion|Jira|everything/i
        );
    });

    it.each(LANGS)("%s: the footer keeps its line", (lang) => {
        const { container } = renderHome(lang);
        expect(container.querySelector("footer")?.textContent).toContain(
            lang === "ja"
                ? "AIに任せる。仕事の記録は、あなたの手元に。"
                : "Let AI do the work. Keep the record in your hands."
        );
    });
});

describe("the free month and the price are the server's to give", () => {
    const NUMBERS =
        /\$\d|¥|￥|\d円|30 days|30日|free month|first month|最初の1か月|初月|1か月無料/i;

    it.each(LANGS)("%s: no answer means no number and no promise", (lang) => {
        const { container } = renderHome(lang);
        expect(heroNote(container)).toBe(HOME_COPY[lang].hero.note);
        expect(container.querySelector("main")!.textContent).not.toMatch(NUMBERS);
        expect(JSON.stringify(HOME_COPY[lang])).not.toMatch(NUMBERS);
    });

    it.each(LANGS)("%s: nor does an answer with the offer off", async (lang) => {
        vi.mocked(fetchPublicBillingPlans).mockResolvedValue(plans(false));
        const { container } = renderHome(lang);
        await vi.waitFor(() => expect(fetchPublicBillingPlans).toHaveBeenCalled());
        await Promise.resolve();
        expect(heroNote(container)).toBe(HOME_COPY[lang].hero.note);
        expect(container.querySelector("main")!.textContent).not.toMatch(NUMBERS);
    });

    it.each([
        [
            "en",
            "usd",
            1000,
            "Claude connection free for 30 days, no card. After that, Core is $10 a month. ChatGPT is planned.",
        ],
        [
            "ja",
            "jpy",
            1200,
            "Claudeとの接続は30日間無料、カード不要。その後は月1,200円。ChatGPTは対応予定です。",
        ],
        ["en", "usd", null, "Claude connection free for 30 days, no card. ChatGPT is planned."],
    ] as const)("%s, %s %s: with the offer on", async (lang, currency, amount, said) => {
        vi.mocked(fetchPublicBillingPlans).mockResolvedValue(plans(true, currency, amount));
        const { container } = renderHome(lang);
        await vi.waitFor(() => expect(heroNote(container)).toBe(said));
        const cost = [...container.querySelectorAll("#questions details")].find((el) =>
            el.textContent?.startsWith(lang === "ja" ? "料金は" : "What does it cost")
        )!;
        expect(cost.textContent).toContain(said.split(lang === "ja" ? "ChatGPT" : " ChatGPT")[0]);
    });
});

describe("what left the home page is on the Features page", () => {
    const Where = () => {
        const { pathname, hash, search } = useLocation();
        return <p data-testid="where">{`${pathname}${search}${hash}`}</p>;
    };

    it.each(["decision", "workspace", "ask", "mcp", "secretary", "trust"])(
        "/home#%s lands on its block",
        (anchor) => {
            setLanguage("en-US");
            render(
                <MemoryRouter initialEntries={[`/home?lang=en#${anchor}`]}>
                    <Routes>
                        <Route element={<LandingPage />} path="/home" />
                        <Route element={<Where />} path="/features-guide" />
                    </Routes>
                </MemoryRouter>
            );
            expect(screen.getByTestId("where").textContent).toBe(
                `/features-guide?lang=en#${anchor}`
            );
        }
    );

    it("an old Japanese address stays Japanese", () => {
        setLanguage("en-US");
        localStorage.setItem("genos-locale", "en");
        window.history.replaceState({}, "", "/ja/home#mcp");
        render(
            <MemoryRouter initialEntries={["/home#mcp"]}>
                <Routes>
                    <Route element={<LandingPage />} path="/home" />
                    <Route element={<Where />} path="/ja/features-guide" />
                </Routes>
            </MemoryRouter>
        );
        expect(screen.getByTestId("where").textContent).toBe("/ja/features-guide#mcp");
    });

    it.each(LANGS)("%s: all six are there, with their anchors", (lang) => {
        setLanguage(lang === "ja" ? "ja-JP" : "en-US");
        const { container } = render(
            <MemoryRouter>
                <FeaturesPage />
            </MemoryRouter>
        );
        for (const id of ["decision", "workspace", "ask", "mcp", "secretary", "trust"]) {
            expect(container.querySelector(`#${id}`)).not.toBeNull();
        }
    });

    it.each(LANGS)("%s: they still say nothing ruled out (MIP-1753)", (lang) => {
        const t = FEATURES_MORE_COPY[lang];
        const text = JSON.stringify([
            t.workspace.kicker,
            t.workspace.title,
            t.workspace.sub,
            t.receipts,
            t.mcp.kicker,
            t.mcp.title,
            t.mcp.sub,
            t.mcp.points,
            t.mcp.clients,
            t.secretary.kicker,
            HOME_COPY[lang].cta,
        ]);
        const ruledOut: Array<[string, RegExp]> = [
            ["MCP native", /MCP[- ]?native|MCPネイティブ/i],
            ["Secretary", /secretary|秘書/i],
            ["everything, one place", /everything|one place|仕事に関わるすべて|ひとつの場所/i],
            ["every answer", /every answer|every change|すべての答え|必ず/i],
            ["always ask first", /always ask|事前に確認/i],
            ["any MCP client", /any MCP client|その他のMCPクライアント/i],
            ["ChatGPT works", /Claude and ChatGPT|ClaudeやChatGPT/i],
            [
                "a data-safety line",
                /never stored|保存しません|delete your account|アカウント削除/i,
            ],
            ["connected team", /team's work connected|つながる感覚/i],
        ];
        expect(ruledOut.filter(([, re]) => re.test(text)).map(([name]) => name)).toEqual([]);
    });

    it.each(LANGS)("%s: the MCP clients are Claude (available) and ChatGPT (coming)", (lang) => {
        expect(
            FEATURES_MORE_COPY[lang].mcp.clients.map((c) => [c.name, Boolean(c.coming)])
        ).toEqual([
            ["Claude", false],
            ["ChatGPT", true],
        ]);
    });
});

describe("the team section (MIP-1738)", () => {
    // The English is the wording Ken approved on 2026-12-11, checked against a two-account run.
    // A change of these words needs that check again, so the sentence is pinned whole.
    it("says the approved sentence, word for word", () => {
        expect(HOME_COPY.en.team.body).toBe(
            "What your Claude writes into a shared project is there for every member of that project: a teammate's Claude finds it in a few minutes and can answer why you decided it. Your private notes and private projects stay private."
        );
    });

    it.each(LANGS)(
        "%s: one heading and one paragraph, after the one-person story, no link away",
        (lang) => {
            const { container } = renderHome(lang);
            const section = container.querySelector("#team") as HTMLElement;
            expect(section.previousElementSibling?.id).toBe("record");
            expect(section.querySelector("h2")?.textContent).toBe(HOME_COPY[lang].team.title);
            expect(section.querySelector("p")?.textContent).toBe(HOME_COPY[lang].team.body);
            expect(section.querySelectorAll("h2, p")).toHaveLength(2);
            // Only the clip's own two tools (pause, enlarge): nothing leads away from the page.
            expect(section.querySelectorAll("a")).toHaveLength(0);
            expect(section.querySelectorAll("button:not(.lp-clip button)")).toHaveLength(0);
        }
    );

    it.each(LANGS)("%s: claims nothing the check did not verify", (lang) => {
        const text = Object.values(HOME_COPY[lang].team).join(" ");
        // Outside what was checked, so not claimed: speed, a second team or company, a shared
        // memory, and membership changes.
        expect(text).not.toMatch(/instant|immediately|at once|right away|すぐ|即座|直ちに|瞬時/i);
        expect(text).not.toMatch(/organi[sz]ation|compan(y|ies)|組織|会社をまたい/i);
        expect(text).not.toMatch(/shared memory|shares? (its|your) memory|共有メモリ|記憶を共有/i);
        expect(text).not.toMatch(/remov|leaves|revok|削除|外され|退出/i);
    });
});

describe("the lines the first wording pass left (MIP-1753 follow-up)", () => {
    const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

    it("the Japanese students card no longer says 'one place'", () => {
        const text = JSON.stringify(HOME_COPY.ja);
        expect(text).not.toContain("講義・ノート・課題を、ひとつの場所に");
        expect(text).toContain("講義・ノート・課題が、つながる。");
    });

    it.each(LANGS)("%s: the reply-drafts line does not promise 'always'", (lang) => {
        const text = JSON.stringify(FEATURES_MORE_COPY[lang].secretary);
        expect(text).not.toMatch(/always press send|送信するのはいつもあなた/);
        expect(text).toMatch(/you press send|送信するのはあなた/);
    });

    it("the developer and features pages name Claude, not any MCP client", () => {
        for (const file of ["src/lp/DevelopersPage.tsx", "src/i18n/locales/en/featuresPage.ts"]) {
            expect(read(file)).not.toMatch(/any MCP client|or any MCP client/i);
        }
        expect(read("src/lp/DevelopersPage.tsx")).toContain("Connect Claude to it and it can");
        expect(read("src/i18n/locales/en/featuresPage.ts")).toContain(
            "Connect Claude Code and sign in with your Genos account: no keys to copy"
        );
    });
});
