import type { Lang } from "../lpLang";

/**
 * /home copy, Japanese and English (MIP-1232; the message of MIP-4208).
 *
 * Written, not translated: the Japanese is its own text for the market it was written for.
 * The headline, the texts under it, the three steps, the three pillars, the record section and
 * the "also inside" line are the words Ken approved on 2027-01-01 (picture: task note 1581),
 * word for word: `LandingPageAgentRecord.test.tsx` pins them. Change them only with Ken.
 *
 * Truth rules for this file:
 *  - Anything not live in production says so ("planned").
 *  - No price and no free month here: they come from the public plans answer (`useOfferLine`),
 *    so the page never names an offer that is off.
 *  - Nothing about model training: the privacy page deliberately makes no such claim.
 *  - "Works with Claude today; ChatGPT is planned"; other agents are not supported yet.
 *  - Genos keeps what the agent writes, not the whole conversation. Never "automatic",
 *    "everything", "always" or "AI memory of everything", and no claim about other AI apps.
 *  - No number, logo or quote that is not real.
 *  - `team` (MIP-1738, Ken 2026-12-11) is the one team claim: a teammate's Claude finds what yours
 *    wrote into a shared project, a few minutes later. It never says instant, across
 *    organizations or shared memory.
 *
 * What left this page in MIP-4208 is on the Features page (`copy/featuresMore.ts`).
 */

/**
 * The one claim that waits for a check. The recording check (MIP-4200) decides by 2027-01-06
 * whether "without the manual management" stays. If it does not, the English becomes
 * "with much less managing by hand" (Japanese draft for Ken: 自分の手で管理する手間は、ぐっと減ります。).
 * Only these two strings change.
 */
const WITHOUT_MANAGING: Record<Lang, string> = {
    en: "without the manual management",
    ja: "自分の手で管理しなくても大丈夫です。",
};

/**
 * The setup the headline was checked with, under the price line (Ken, 2027-01-01, MIP-4208): the
 * recording check (MIP-4200) showed "organizes itself" for Claude Code with the Genos plugin only.
 * The English is Ken's; the Japanese is a draft for him.
 */
const TESTED_SETUP: Record<Lang, string> = {
    en: "Tested most with Claude Code and the Genos plugin.",
    ja: "主にClaude CodeとGenosプラグインで検証しています。",
};

export type PillarKey = "less" | "status" | "why";

export type HomeCopy = {
    meta: { title: string; description: string };
    hero: {
        title: string;
        sub: string;
        primary: string;
        secondary: string;
        /** Under the buttons while there is no offer to name. */
        note: string;
        /** Said after the offer line. */
        planned: string;
        /** The setup the headline was checked with. */
        tested: string;
    };
    how: {
        kicker: string;
        title: string;
        steps: Array<{ title: string; body: string }>;
        plan: string;
        link: string;
    };
    /** The film of one job (`ONE_JOB_FILM`). */
    oneJob: { title: string };
    pillars: Array<{ key: PillarKey; title: string; body: string }>;
    record: {
        title: string;
        points: Array<{ lead: string; text: string }>;
    };
    /** The same record inside a shared project. */
    team: { title: string; body: string };
    /** One quiet line to the Features page. */
    also: { text: string; link: string };
    questions: {
        title: string;
        /** `cost`: the answer that takes the offer line, and links to the plans. */
        items: Array<{ q: string; a: string; cost?: boolean }>;
        plans: string;
    };
    integrations: { label: string; items: string[] };
    audiences: { title: string; items: Array<{ to: string; title: string; body: string }> };
    cta: { title: string; body: string; primary: string; secondary: string };
};

export const HOME_COPY: Record<Lang, HomeCopy> = {
    ja: {
        meta: {
            title: "Genos — 仕事が、ひとりでに整理されていく。",
            description: `いつもどおりClaudeと仕事をするだけ。タスク、進み具合、決めたことの整理を、Genosが手伝います。${WITHOUT_MANAGING.ja}`,
        },
        hero: {
            title: "仕事が、ひとりでに整理されていく。",
            sub: `いつもどおりClaudeと仕事をするだけ。タスク、進み具合、決めたことの整理を、Genosが手伝います。${WITHOUT_MANAGING.ja}`,
            primary: "無料で始める",
            secondary: "デモを試す",
            note: "現在はClaudeに対応。ChatGPTは対応予定です。一度つなぐだけで使えます。",
            planned: "ChatGPTは対応予定です。",
            tested: TESTED_SETUP.ja,
        },
        how: {
            kicker: "使い方",
            title: "一度つなぐだけ。あとは、いつもどおり。",
            steps: [
                {
                    title: "いつもどおり、Claudeに頼む",
                    body: "計画、調べもの、制作。Genosを開く必要はありません。",
                },
                {
                    title: "Claudeが書き残す",
                    body: "タスク、進み具合、決めたこととその理由。",
                },
                {
                    title: "見たいときに見る",
                    body: "何があったか、何を待っているかが分かります。編集も削除もできます。",
                },
            ],
            plan: "エージェントの接続にはCoreプラン以上が必要です。",
            link: "接続方法を見る",
        },
        oneJob: { title: "ひとつの仕事を、最初から最後まで見る" },
        pillars: [
            {
                key: "less",
                title: "管理の手間が減る",
                body: "チケットを書く、ステータスを直す。その手間が減ります。Claudeが仕事をしながら記録します。",
            },
            {
                key: "status",
                title: "いまの状況が分かる",
                body: "終わったこと、進んでいること、あなたを待っていることが、1ページで分かります。",
            },
            {
                key: "why",
                title: "数週間後でも、理由が分かる",
                body: "新しいチャットで「なぜそう決めた？」と聞くと、Claudeが理由の書かれたノートを読みます。",
            },
        ],
        record: {
            title: "仕事を、AIの記憶だけに残さない。",
            points: [
                {
                    lead: "開いて読める",
                    text: "残るのはタスク、コメント、ノートです。Claudeとの会話のコピーではありません。",
                },
                {
                    lead: "直せる",
                    text: "Claudeが書いたものは、編集も削除もできます。Claudeが書いたものには印がつきます。",
                },
                {
                    lead: "できることは、あなたが決める",
                    text: "削除は、あなたが許可しない限りできません。接続は設定からいつでも切れます。",
                },
            ],
        },
        // TODO(copy): the Japanese and the heading are drafts; Ken to review (MIP-1738).
        team: {
            title: "チームで使うとき",
            body: "あなたのClaudeが共有プロジェクトに書き込んだ内容は、そのプロジェクトのメンバー全員が読めます。ほかのメンバーのClaudeも数分で見つけ、あなたがなぜそう決めたのかに答えられます。個人のノートやプライベートプロジェクトは、非公開のままです。",
        },
        also: {
            text: "チームのチャット、ノート、Genos AIも入っています。",
            link: "機能をすべて見る",
        },
        questions: {
            title: "よくある質問",
            items: [
                {
                    q: "Genosは何を記録しますか？",
                    a: "エージェントがGenosに作成・更新したタスク、コメント、ノートです。Claudeなど外部アプリとの会話の記録そのものは保存しません。Genosに組み込まれたGenos AIとの会話は、あとで見返せるよう保存され、削除もできます。",
                },
                {
                    q: "どのAIエージェントで使えますか？",
                    a: "現在はClaudeに対応しています。claude.ai、Claude Desktop、Claude Codeで利用できます。ChatGPTは対応予定です。その他のエージェントは、現在対応していません。",
                },
                {
                    q: "エージェントが書いたものを、自分で編集・削除できますか？",
                    a: "はい。エージェントが作成したものも、あなたのワークスペースにある通常のタスク・コメント・ノートです。自分で作成したものと同じように、開いて確認し、編集・削除できます。",
                },
                {
                    // TODO(copy): the question is a draft; Ken to review. The answer is two lines the page already said.
                    q: "料金はいくらですか？",
                    a: "Freeプランではチャット・タスク・ノートとGenos AIの回答を使えます。エージェントの接続にはCoreプラン以上が必要です。",
                    cost: true,
                },
                {
                    q: "どのプランが必要ですか？",
                    a: "エージェントの接続にはCoreプラン以上が必要です。Freeプランでは、チャット・タスク・ノートと、Genos AIの回答（読み取りのみ）をご利用いただけます。Core以上でGenos AIによる変更とClaudeの接続、レポートが、Pro以上で複数タスクの計画とGitHubの読み取りが加わります。",
                },
                {
                    q: "Genosが記録する私の活動は、誰が見られますか？",
                    a: "あなただけです。AIアプリがどの項目に触れたかというGenosの記録は、あなただけが見られ、チームのダッシュボードや他の人への回答には使われません。設定 › Genos › Genosが覚えていること でオフにすると削除されます。AIアプリがタスクを変更すると、そのタスクを開けるチームのメンバーには、あなたのAIアプリによる変更であることが30分間表示されます。読み取っただけの内容は、ほかの人には表示されません。タスク・ノート・チャットは共有の記録で、ワークスペースの権限に従います。Genos AIの回答は別に保存され、削除したり、チームへの共有を止めたりできます。",
                },
                {
                    q: "登録せずに試せますか？",
                    a: "はい。デモを開くと、チャット・タスク・ノートが入ったサンプルチームのワークスペースが日本語または英語で開きます。インストールもカードも不要です。",
                },
            ],
            plans: "プランを比較する",
        },
        integrations: {
            label: "その他の連携",
            items: ["Googleカレンダー", "GitHub"],
        },
        audiences: {
            title: "あなたの仕事のかたちに合わせて",
            items: [
                {
                    to: "/for-research",
                    title: "研究・研究室",
                    body: "仮説・実験・結果を、次の実験までつなぐ。",
                },
                {
                    to: "/for-teams",
                    title: "業務チーム",
                    body: "会議・メモ・フォローアップを、取りこぼさない。",
                },
                {
                    to: "/for-projects",
                    title: "プロジェクト・スタートアップ",
                    body: "決定・仕様・タスクを、ずれないままに。",
                },
                {
                    to: "/for-students",
                    title: "学生・ゼミ",
                    body: "講義・ノート・課題が、つながる。",
                },
            ],
        },
        cta: {
            title: "エージェントが残した記録を、見てみよう。",
            body: "数秒でデモを開くか、無料のワークスペースを作成できます。",
            primary: "無料で始める",
            secondary: "デモを試す",
        },
    },
    en: {
        meta: {
            title: "Genos — Your work organizes itself.",
            description: `Work with Claude as usual. Genos helps keep your tasks, progress and decisions organized, ${WITHOUT_MANAGING.en}.`,
        },
        hero: {
            title: "Your work organizes itself.",
            sub: `Work with Claude as usual. Genos helps keep your tasks, progress and decisions organized, ${WITHOUT_MANAGING.en}.`,
            primary: "Start free",
            secondary: "Try the demo",
            note: "Works with Claude today. ChatGPT is planned. Connect once to start.",
            planned: "ChatGPT is planned.",
            tested: TESTED_SETUP.en,
        },
        how: {
            kicker: "How it works",
            title: "Connect once. Then work as usual.",
            steps: [
                {
                    title: "Ask Claude as usual.",
                    body: "Plan, research, build. You don't open Genos.",
                },
                {
                    title: "It writes things down.",
                    body: "Tasks, progress, and decisions with the reason.",
                },
                {
                    title: "Look when you want.",
                    body: "See what happened and what needs you. Edit or delete any of it.",
                },
            ],
            plan: "Connecting an AI agent requires the Core plan or above.",
            link: "See how to connect",
        },
        oneJob: { title: "Watch one job from start to finish" },
        pillars: [
            {
                key: "less",
                title: "Less to manage",
                body: "Fewer tickets to write, fewer statuses to update. Claude records the work while it works.",
            },
            {
                key: "status",
                title: "See where things stand",
                body: "What is done, what is moving and what needs you, on one page.",
            },
            {
                key: "why",
                title: "Know why, weeks later",
                body: "Ask in a new chat why you decided something. Claude reads the note with the reason.",
            },
        ],
        record: {
            title: "Don't leave your work in AI's memory alone.",
            points: [
                {
                    lead: "You can open it.",
                    text: "Tasks, comments and notes, not a copy of your chats with Claude.",
                },
                {
                    lead: "You can change it.",
                    text: "Edit or delete anything Claude wrote. You see what came from Claude.",
                },
                {
                    lead: "You decide what it may do.",
                    text: "Deleting is off unless you allow it. Disconnect in Settings at any time.",
                },
            ],
        },
        team: {
            // TODO(copy): the heading is a draft; Ken to review (MIP-1738).
            title: "With your team",
            // The draft wording Ken approved on 2026-12-11, as written.
            body: "What your Claude writes into a shared project is there for every member of that project: a teammate's Claude finds it in a few minutes and can answer why you decided it. Your private notes and private projects stay private.",
        },
        also: {
            text: "Also inside: team chat, notes and Genos AI.",
            link: "See all features",
        },
        questions: {
            title: "Questions",
            items: [
                {
                    q: "What does Genos record?",
                    a: "Genos records the tasks, comments, and notes your AI agent creates or updates in your workspace. It does not keep a transcript of your conversations with Claude or other outside apps. Conversations with Genos AI, the assistant built into Genos, are saved so you can return to them, and you can delete them.",
                },
                {
                    q: "Which AI agents does Genos support?",
                    a: "Genos currently works with Claude on claude.ai, Claude Desktop, and Claude Code. ChatGPT is planned. Other AI agents are not supported yet.",
                },
                {
                    q: "Can I edit or delete content created by my AI agent?",
                    a: "Yes. Anything your agent creates becomes a regular task, comment, or note in your workspace. You can open, review, edit, or delete it just like content you created yourself.",
                },
                {
                    // The answer is two lines the page already said. The free month is added in front of
                    // it only while the server says the offer is on.
                    q: "What does it cost?",
                    a: "Free: chat, tasks, notes and Genos AI answers. Connecting an AI agent requires the Core plan or above.",
                    cost: true,
                },
                {
                    q: "Which plan do I need to connect an AI agent?",
                    a: "Connecting an AI agent requires the Core plan or above. Free includes chat, tasks, notes and Genos AI answers (read-only). Core and up add Genos AI actions, the Claude connection and reports; Pro and up add multi-task plans and GitHub pull-request reading.",
                },
                {
                    q: "Who can see what Genos notes about my work?",
                    a: "Only you. The record Genos keeps of which items your AI apps touched is visible only to you, never in team dashboards or other people's answers. Turn it off in Settings › Genos › What Genos remembers and it is deleted. When your AI app changes a task, teammates who can open the task see for 30 minutes that it was yours. What it only read stays private. Your tasks, notes and chat messages are shared records and follow workspace access. Your Genos AI answers are saved separately; you can delete them or stop sharing them with teammates.",
                },
                {
                    q: "Can I try it without signing up?",
                    a: "Yes. The demo opens a sample team's workspace, with chats, tasks and notes already in it, in English or Japanese. Nothing to install, no card.",
                },
            ],
            plans: "Compare plans",
        },
        integrations: {
            label: "Also integrates with",
            items: ["Google Calendar", "GitHub"],
        },
        audiences: {
            title: "Made for how you work",
            items: [
                {
                    to: "/for-research",
                    title: "Research and labs",
                    body: "Hypotheses, experiments and results, linked to the next experiment.",
                },
                {
                    to: "/for-teams",
                    title: "Business teams",
                    body: "Meetings, notes and follow-ups that don't fall through.",
                },
                {
                    to: "/for-projects",
                    title: "Projects and startups",
                    body: "Decisions, specs and tasks that stay in sync.",
                },
                {
                    to: "/for-students",
                    title: "Students",
                    body: "Lectures, notes and assignments in one place.",
                },
            ],
        },
        cta: {
            title: "See what your agent leaves behind.",
            body: "Open the demo in seconds, or start a free workspace.",
            primary: "Start free",
            secondary: "Try the demo",
        },
    },
};
