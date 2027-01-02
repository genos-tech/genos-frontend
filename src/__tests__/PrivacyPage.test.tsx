/**
 * `/privacy` — the privacy policy. Pins what must never silently
 * vanish or drift: the operative heading, every processor the code sends
 * data to (in BOTH languages), the hosting statement, the in-app
 * deletion route, the opt-out claim, and the contact address. Also pins
 * the claims that must NOT come back until verified.
 *
 * When a processor is added or removed, update `PROCESSORS` in
 * privacyProcessors.ts AND `EXPECTED_PROCESSORS` here (that duplication is the
 * point: it makes a silent edit to the table show up in review).
 */
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import PrivacyPage from "../lp/PrivacyPage";
import { PROCESSORS } from "../lp/privacyProcessors";
import { IN_FORCE_ON_EN, IN_FORCE_ON_JA } from "../lp/reportTextsDates";

const EXPECTED_PROCESSORS = [
    "Railway",
    "Google Cloud Storage",
    "Google（Gemini）",
    "Anthropic（Claude）",
    "OpenAI",
    "Cohere",
    "Tavily",
    "Stripe",
    "Resend",
    "PostHog",
    "GIPHY",
    "Google（サインイン・カレンダー）",
    "Apple（サインイン）",
    "GitHub",
    "ブラウザ提供元のプッシュ通知サービス（Apple・Google・Mozilla）",
    "Apple（iPhone アプリの通知）",
    "Cloudflare",
    "LiveKit",
];

const renderPage = () =>
    render(
        <MemoryRouter>
            <PrivacyPage />
        </MemoryRouter>
    );

/** The Japanese and English sections, split at the English heading. */
const splitText = (text: string) => {
    const at = text.indexOf("Privacy Policy (English summary)");
    expect(at).toBeGreaterThan(0);
    return { ja: text.slice(0, at), en: text.slice(at) };
};

describe("PrivacyPage", () => {
    it("renders the operative policy and both language sections", () => {
        renderPage();
        expect(screen.getByText("プライバシーポリシー")).toBeTruthy();
        expect(screen.getByText("Privacy Policy (English summary)")).toBeTruthy();
        // Hide-not-delete honesty.
        expect(screen.getByText(/データの削除ではありません/)).toBeTruthy();
        // The contact address is a link in the Japanese and the English requests sections.
        // Counted inside the page's <main>: the shared footer (LpShell) repeats it too.
        expect(
            within(screen.getByRole("main")).getAllByText("genos.support@genosai.dev").length
        ).toBe(2);
    });

    it("says when it was last updated, in both languages, under the title", () => {
        renderPage();
        const ja = screen.getByText(new RegExp(`^最終更新日：2027年1月2日.*${IN_FORCE_ON_JA}`));
        const en = screen.getByText(
            new RegExp(`^Last updated: January 2, 2027.*${IN_FORCE_ON_EN}`)
        );
        const header = screen.getByRole("heading", { level: 1 }).closest("header");
        expect(header).toContainElement(ja);
        expect(header).toContainElement(en);
        expect(ja).toHaveAttribute("lang", "ja");
        expect(en).toHaveAttribute("lang", "en");
    });

    it("says what the Mac app keeps and where it downloads from, in both languages", () => {
        renderPage();
        expect(
            screen.getByText(/アプリは genosai\.dev を専用のウィンドウで表示する/)
        ).toBeTruthy();
        expect(screen.getByText("Genos for Mac.")).toBeTruthy();
    });

    // MIP-3663: the approved paragraph, word for word, after the AI-app call log one.
    it("says what publishing and reporting a skill keeps, after the AI-app call log", () => {
        renderPage();
        const approved = {
            "AI アプリの呼び出しログ":
                "公開スキルと報告：スキルを公開すると、Genos にサインインしているすべての方が、公開した版のタイトル、説明、タグ、本文を閲覧・実行・コピーできるようになり、作成者として公開ハンドルと表示名（設定した場合）が表示されます。メールアドレスとチーム名は表示されません。公開はいつでも中止できます。ほかの方がすでに作成したコピーは、その方の手元に残ります。アカウントを削除すると、公開していたスキルは削除されます。スキル（公開されたもの、またはチームで共有されたもの）を報告すると、報告した方、対象のスキルと版、理由、記入したコメント（1,000 文字まで）を保存します。Genos の運営者が、報告と対象のスキルの本文を読んで判断します。作成者には、誰が報告したかを伝えません。コメントは対応を終えてから 90 日後に、報告のそのほかの記録は 1 年後に削除します。対応を待っている報告は、対応が終わるまで保存します。",
            "AI-app call log:":
                "Published skills and reports: when you publish a skill, everyone signed in to Genos can read, run and copy the version you published (its title, description, tags and text), with your public handle and, if you set one, your display name as the author. Your email address and team name are not shown. You can stop sharing it at any time; copies people already made stay theirs. If you delete your account, your published skills are deleted. When you report a skill (a published one or one shared in your team), we store who reported it, the skill and its version, the reason and your note (up to 1,000 characters). The people who run Genos read the report and the skill's text to decide. The author is not told who reported. The note is deleted 90 days after the report is decided and the rest one year after; a report waiting for a decision is kept until then.",
        };
        for (const [before, paragraph] of Object.entries(approved)) {
            const log = screen.getByText(before, { selector: "b" }).closest("p");
            expect(log?.nextElementSibling?.textContent).toBe(paragraph);
        }
    });

    it("says what is kept about reports and blocks, who sees it and for how long (MIP-3634)", () => {
        renderPage();
        const text = screen.getByRole("main").textContent ?? "";
        for (const sentence of [
            "保存するのは送信を止めた回数のみで、本文は保存しません。",
            "AI 機能が通報の内容を読み取ることはありません。",
            "通報された本人が見ることはできません。",
            "写しと補足は対応の完了から 90 日後、通報のその他の記録は対応の完了から 1 年後に削除されます。",
            "誰かがあなたを通報またはブロックしたかどうかは記載されません。",
            "We store only how often something was stopped, not the text.",
            "The AI features do not read them.",
            "The reported person cannot see them.",
            "deleted 90 days after the report was answered, and the rest of the report one year",
            "It does not say whether someone reported or blocked you.",
        ])
            expect(text).toContain(sentence);
    });

    // MIP-4307: what a connected AI app receives, who gets it and how to end it.
    it("says what a connected AI app receives and how to disconnect it, in both languages", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        for (const [text, sentences] of [
            [
                ja,
                [
                    "4. 接続した AI アプリ",
                    "ダイレクトメッセージを含みます",
                    "メンバーの名前とメールアドレス",
                    "その事業者の利用規約とプライバシーポリシーに従って扱われます",
                    "「設定 → Developer → 接続済みアプリ」で「取り消す」",
                    "未送信のチャットの下書きは削除されます",
                    "接続を解除してから 90 日後",
                    "チームのオーナーと編集者は",
                ],
            ],
            [
                en,
                [
                    "Connected AI apps",
                    "including direct messages",
                    "your teammates’ names and email addresses",
                    "handled under that company’s terms and privacy policy",
                    "Settings → Developer → Connected apps → Revoke",
                    "except chat drafts you have not sent",
                    "deleted 90 days after you disconnect the app",
                    "the owner and editors of a team you chose",
                ],
            ],
        ] as const)
            for (const sentence of sentences) expect(text).toContain(sentence);
    });

    // MIP-4318: the record of what AI apps opened or changed, and the notices of what they did.
    // The periods and the defaults are genos-api's (`member_events`, `item_activity`,
    // `ai_app_switches`, `ai_app_notice_retention`).
    it("says what is kept about what an AI app opened, and what it is told about", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        for (const [text, sentences] of [
            [
                ja,
                [
                    "タイトルや本文、アプリが送った内容や受け取った内容は記録しません",
                    "AI アプリを使っていない場合も含め",
                    "記録は 180 日後、件数は 365 日後に削除されます",
                    "「設定 → Genos → Genosが記憶していること」",
                    "「自分の作業を記録する」をオフにすると、記録と件数に加えて、あなたが設定した重要度",
                    "この設定にかかわらず届きます",
                    "コメント・ノート・マイルストーン・To-Do の削除",
                    "「設定 → 通知」の「AI アプリの操作」",
                    "お知らせは 90 日後に削除されます",
                ],
            ],
            [
                en,
                [
                    "It holds no title or text, and nothing the app sent or received.",
                    "Whether or not you use an AI app",
                    "The record is deleted after 180 days and the counts after 365.",
                    "Settings → Genos → What Genos remembers",
                    "together with the importance settings you made",
                    "it is always sent",
                    "deleting a comment, note, milestone or to-do",
                    "Settings → Notifications → What my AI apps do",
                    "Notices are deleted after 90 days",
                ],
            ],
        ] as const)
            for (const sentence of sentences) expect(text).toContain(sentence);
    });

    it("lists exactly the expected processors, in both languages", () => {
        const { container } = renderPage();
        expect(PROCESSORS.map((p) => p.name)).toEqual(EXPECTED_PROCESSORS);
        const { ja, en } = splitText(container.textContent ?? "");
        for (const name of EXPECTED_PROCESSORS) {
            expect(ja, `JA missing ${name}`).toContain(name);
            expect(en, `EN missing ${name}`).toContain(name);
        }
        // Each processor has real text in both languages, not a stub.
        for (const p of PROCESSORS) {
            expect(p.ja.length).toBeGreaterThan(20);
            expect(p.en.length).toBeGreaterThan(20);
        }
    });

    it("carries the approved huddle wording for LiveKit, with 90 days, word for word", () => {
        const livekit = PROCESSORS.find((p) => p.name === "LiveKit");
        expect(livekit?.ja).toBe(
            "ハドル（チャット内の音声・ビデオ通話）の中継。ハドルに参加すると、音声と、ご自身でオンにした場合のカメラの映像および共有した画面、ならびに送ったリアクションと挙手が、LiveKit のサーバーを経由して他の参加者に届きます。その際、IP アドレス、ブラウザや端末の技術的な情報、参加者と通話を区別するためのランダムな ID も LiveKit に届きます。氏名、メールアドレス、チャットの名前を ID や通話名として送ることはありません。通常は近くのサーバーが使われますが、米国を含む日本国外で処理されることがあります。当サービスはハドルの録音・録画を行いません。誰がいつどのハドルを開始し、また参加したかを当サービスで記録し、90 日後に削除します。また、プランごとの月間上限を適用するため、各利用者が開始したハドルで当月に使われた合計時間を記録します。過去の月の合計は、翌月以降にいずれかのハドルが利用された時点で削除します。"
        );
        expect(livekit?.en).toBe(
            "Carries huddles (audio and video calls in a chat). When you join a huddle, your voice, and your camera picture and shared screen if you turn them on, and the reactions and raised hands you send, reach the other participants through LiveKit's servers. LiveKit also receives your IP address, technical details of your browser and device, and random IDs that tell participants and calls apart. We do not send your name, your email address or the chat's name as an ID or call name. A server near you is normally used, but the call may be processed outside Japan, including in the United States. We do not record huddles. We keep a record of who started and who joined which huddle and when, and delete it after 90 days. To apply each plan's monthly limit, we also keep the total time used this month in the huddles each person started. The total of a past month is deleted once any huddle is used in a later month."
        );
    });

    it("discloses the processors the page used to omit, with what they receive", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        // OpenAI embeddings of indexed content.
        expect(ja).toMatch(/OpenAI：設定により選択された場合のみ/);
        expect(en).toMatch(/OpenAI: Used only when it is configured/);
        // Production embeddings are on Google Cloud (Vertex AI), and the page says so.
        expect(ja).toMatch(/Google（Gemini）.*検索用の索引（埋め込み）.*Vertex AI/);
        expect(en).toMatch(/Google（Gemini）[^]*?embeddings[^]*?Vertex AI/);
        // Cohere only when configured.
        expect(ja).toMatch(/Cohere：検索結果の並べ替え.*設定した場合のみ/);
        expect(en).toMatch(/Cohere: Used only when it is configured/);
        // GIPHY media is loaded by the browser or the app from GIPHY directly.
        expect(ja).toMatch(/GIPHY.*ブラウザやアプリが直接読み込む/);
        expect(en).toMatch(/GIPHY.*loaded by your browser or the iPhone app directly/);
        // Google sign-in and calendar.
        expect(ja).toMatch(/Google（サインイン・カレンダー）.*カレンダー/);
        expect(en).toMatch(/Signing in with Google.*calendar/);
    });

    it("says what the iPhone app's question before AI covers, and what it does not", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(ja).toContain("アプリで AI 機能を初めて使う前に許可を確認します");
        expect(ja).toContain("回答にかかわらず、すべてのコンテンツについて");
        expect(en).toContain("asks for your permission before you first use an AI feature");
        expect(en).toContain("the search index is built with Google's AI for all content");
    });

    it("describes the analytics truthfully: team ID, not the team name, and not anonymous", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(ja).toMatch(/PostHog：プロダクト分析。同意していただいた場合にのみ送信します。/);
        expect(en).toMatch(/PostHog: Product analytics, sent only with your consent\./);
        // The device fields the in-app analytics sends are listed, not left out.
        expect(ja).toMatch(/ユーザーエージェント、ページのタイトルも送信します/);
        expect(en).toMatch(/user agent and page title are also sent/);
        expect(ja).toContain("チーム名は送信しません");
        expect(en).toContain("The team name is not sent");
        // The data is tied to the user id once signed in, so the page must not call it anonymous.
        expect(en).toMatch(/PostHog: Product analytics[^]*?\(not anonymous\)/);
        expect(ja).toContain("クリックの自動取得とセッション録画は行っていません");
        expect(en).toContain("Click auto-capture and session recording are not used");
    });

    // MIP-1792 (2026-11-21): the PostHog row now says what the in-app analytics sends
    // (device fields), that the IP is not stored by PostHog, and that deletion does not
    // reach PostHog. Counsel's wording is still pending (MIP-1800); pin the facts here.
    it("pins the PostHog facts: consent first, device fields in the app, IP not stored", () => {
        const posthog = PROCESSORS.find((p) => p.name === "PostHog");
        expect(posthog?.ja).toContain("同意していただいた場合にのみ送信します");
        expect(posthog?.ja).toContain("IP アドレスは、PostHog で保存しないよう設定しています");
        expect(posthog?.ja).toContain(
            "アカウントを削除しても、PostHog 上の情報は自動では削除されません"
        );
        expect(posthog?.en).toContain("sent only with your consent");
        expect(posthog?.en).toContain("IP addresses are set not to be stored by PostHog");
        expect(posthog?.en).toContain("Deleting your account does not automatically delete");
        expect(posthog?.en).toContain("Click auto-capture and session recording are not used");
    });

    // MIP-2091 (2026-11-23): counsel approved the GitHub App wording as drafted. The old wording
    // (the `repo` scope, a webhook registered on the person's repositories) must not come back:
    // it describes the legacy OAuth connection that is being retired.
    it("pins the approved GitHub App wording and drops the legacy repo-scope claims", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        const github = PROCESSORS.find((p) => p.name === "GitHub");
        expect(github?.en).toContain(
            "you install the Genos GitHub App on the repositories you choose"
        );
        expect(github?.en).toContain(
            "It cannot read your code, and it cannot change anything on GitHub."
        );
        expect(github?.en).toContain("we do not keep the answer");
        expect(github?.en).toContain("whoever installed the App can remove it");
        expect(github?.ja).toContain("Genos の GitHub App をインストールしていただきます");
        expect(github?.ja).toContain(
            "コードを読み取ることはできず、GitHub 上の内容を変更することもできません"
        );
        expect(github?.ja).toContain("その結果は保存しません");
        expect(github?.ja).toContain("その時点ですべてのアクセスが止まります");
        // Rendered in both language sections.
        expect(ja).toContain("Genos の GitHub App をインストール");
        expect(en).toContain("install the Genos GitHub App");
        // The legacy claims are gone.
        expect(github?.ja).not.toContain("repo スコープ");
        expect(github?.ja).not.toContain("Webhook を登録します");
        expect(github?.en).not.toContain("the repo scope");
        expect(github?.en).not.toContain("we register a webhook");
    });

    it("states the hosting as Railway, and discloses the Google Cloud Storage cost reports", () => {
        const { container } = renderPage();
        const text = container.textContent ?? "";
        expect(text).toContain("本番環境は Railway 上で稼働");
        expect(text).toContain("Production runs on Railway");
        // The AI cost reports are uploaded to a Cloud Storage bucket (per-user pages stopped, MIP-1791).
        const { ja, en } = splitText(text);
        expect(ja).toMatch(/Google Cloud Storage：AI 利用料の集計ページ/);
        expect(ja).toContain("Vertex AI");
        expect(en).toContain("AI features call Google Vertex AI");
        expect(en).toMatch(/Google Cloud Storage: Stores the daily AI cost reports/);
    });

    it("says the Stripe billing owner's email is sent for a team, not a team email (MIP-1904)", () => {
        const stripe = PROCESSORS.find((p) => p.name === "Stripe");
        expect(stripe?.ja).toContain("チームのオーナー）のメールアドレス");
        expect(stripe?.ja).not.toContain("チームのメールアドレスが送信");
        expect(stripe?.en).toContain("email address of the billing owner");
        expect(stripe?.en).not.toContain("team name and team email");
    });

    it("points deletion at the in-app flow and keeps a contact route", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(ja).toContain("「設定 → アカウント → アカウントを削除」");
        expect(en).toContain("Settings → Account → Delete account");
        // The old "email us to delete your data" instruction is gone, but a
        // fallback for people who cannot sign in remains.
        expect(ja).toContain("サインインできない場合");
        expect(en).toContain("If you cannot sign in");
        // Honest about what in-app deletion does NOT reach.
        expect(ja).toContain("自動的には削除されません");
        expect(en).toContain("not deleted automatically");
        // Stripe keeps the customer record after account deletion (MIP-874).
        expect(ja).toMatch(
            /Stripe[^]*?アカウントを削除しても、Stripe 上の顧客情報と請求履歴は削除されず/
        );
        expect(en).toMatch(
            /Stripe[^]*?does not delete your customer record or billing history at Stripe/
        );
    });

    it("states the backup retention in both languages (MIP-1976)", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(ja).toMatch(/バックアップ[^]*?最長27日間[^]*?既存のバックアップからは/);
        expect(en).toMatch(/backups of our database and of uploaded files for up to\s+27 days/);
        expect(en).toContain("does not remove it from existing backups until they expire");
    });

    // MIP-2007: DRAFT wording for counsel. Pin the facts the agent-call log promises, so the
    // page cannot drift from them (what is kept, what is never kept, who sees it, 90 days,
    // export, account deletion).
    it("states the private AI-app call log in both languages (MIP-2007 draft)", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(ja).toMatch(/AI アプリの呼び出しログ[^]*?ツールの名前[^]*?ID[^]*?日時[^]*?アプリ/);
        expect(ja).toMatch(/引数、検索のキーワード、結果）は保存しません/);
        expect(ja).toMatch(/ご本人のみで[^]*?件数だけ/);
        expect(ja).toMatch(/90\s*日間保存されたのち削除され、データのエクスポートに含まれます/);
        expect(ja).toMatch(/アカウントを削除すると、記録も削除されます/);
        expect(en).toMatch(/AI-app call log:[^]*?which tool was called[^]*?which app made\s+it/);
        expect(en).toMatch(/no arguments, no search text,\s+no results/);
        expect(en).toMatch(/Only you can see your records; a team owner sees only counts/);
        // MIP-3102: a read with an API key leaves the same record.
        expect(en).toMatch(
            /same record when one of your API keys reads data\s+through the public API/
        );
        expect(ja).toMatch(
            /API キーで公開 API からデータを読み取った場合も、同じように記録します/
        );
        // MIP-3466: a teammate sees for a while that your app changed a task; its reads do not show.
        expect(en).toMatch(
            /teammates who can open the task see for 30 minutes that it\s+was yours\. What it only read stays private\./
        );
        expect(ja).toMatch(
            /タスクを開けるチームのメンバーには[^]*?30\s*分間表示されます[^]*?読み取っただけの内容は、ほかの人には表示されません/
        );
        expect(en).toMatch(
            /kept for 90 days[^]*?included if\s+you export your data[^]*?delete your account/
        );
    });

    // MIP-2289 / MIP-2287: the wording Ken approved on 2026-11-29. The periods match the
    // retention policies in genos-api (`origin/services/retention.py`).
    it("states the retention periods and drops the old 'no deletion period' claim", () => {
        const { container } = renderPage();
        const { ja, en } = splitText((container.textContent ?? "").replace(/\s+/g, " "));
        expect(en).toContain(
            "Some records are deleted automatically on a schedule: task change history after 365 days (the earlier text of a description that an AI app rewrote, after 30 days); earlier versions of notes after 90 days; webhook delivery logs after 30 days; AI assistant questions and answers after 180 days, and their tool output after 30 days; security records after up to 365 days (the IP address and browser after 90 days); AI-app notices and the AI-app call log after 90 days. Your current messages, tasks and notes have no automatic deletion period."
        );
        expect(ja).toMatch(
            /タスクの変更履歴は 365 日後[^]*?30 日後）、ノートの過去の版は 90 日後、Webhook の配信ログは 30 日後/
        );
        expect(ja).toMatch(/質問と回答は 180 日後（そのツール出力は 30 日後）/);
        expect(ja).toMatch(/最長 365 日後（IP アドレスとブラウザの情報は 90 日後）/);
        expect(ja).toContain(
            "現在のメッセージ、タスク、ノートには、自動の削除期間を設けていません"
        );
        expect(en).not.toContain("content has no automatic deletion period yet");
        // The 7-year billing redaction is not scheduled, so the page does not promise it.
        expect(`${ja}${en}`).not.toMatch(/(?<!\d)(?:7 ?years|7 ?年)/);
    });

    it("says deleting the account ends the paid plan at once, with no refund", () => {
        const { container } = renderPage();
        const { ja, en } = splitText((container.textContent ?? "").replace(/\s+/g, " "));
        expect(en).toContain(
            "Your paid plan ends immediately, and the current period is not refunded. Stripe keeps its record of your payments."
        );
        expect(ja).toContain(
            "有料プランは直ちに終了し、利用中の期間の料金は返金されません。お支払いの記録は Stripe が保持します。"
        );
    });

    // MIP-2698: Ken approved this English sentence on 2026-11-29; it is used verbatim.
    it("names Cloudflare Turnstile with the approved sentence, in both languages", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(en).toContain(
            "Cloudflare: To keep automated abuse off our sign-up, sign-in and password-reset forms, we use Cloudflare Turnstile. When you use one of these forms, Cloudflare receives technical information from your browser, such as your IP address, browser details and how the page is used, to judge whether you are a person."
        );
        expect(ja).toMatch(/Cloudflare：[^]*?Cloudflare Turnstile を利用しています/);
    });

    it("says web app and API traffic passes through Cloudflare, in both languages", () => {
        const { container } = renderPage();
        const { ja, en } = splitText(container.textContent ?? "");
        expect(en).toContain(
            "Requests to the Genos website and API, from your browser, connected apps and integrations, pass through Cloudflare's network"
        );
        expect(en).toContain("the content sent and received in those requests");
        expect(ja).toContain("Cloudflare のネットワークを経由するため");
        expect(ja).toContain("これらの通信で送受信される内容");
    });

    it("does not make claims that are unverified or placeholders", () => {
        const { container } = renderPage();
        const text = container.textContent ?? "";
        // No visible placeholders for the owner.
        expect(text).not.toMatch(/TODO|TBD|FIXME/);
        // The "does not train on your data" promise is unverified (MIP-729):
        // reinstate only after the owner confirms the agreement.
        expect(text).not.toMatch(/学習/);
        expect(text).not.toMatch(/do not train|don't train|not train/i);
        expect(text).not.toMatch(/business-tier|business APIs/i);
        // No compliance regimes or certifications asserted.
        expect(text).not.toMatch(/GDPR|CCPA|SOC ?2|ISO ?27001|HIPAA/i);
    });
});
