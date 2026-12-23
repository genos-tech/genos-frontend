import type { ShotName } from "../kit/shots";
import type { Lang } from "../lpLang";

/**
 * /about copy, English and Japanese (MIP-1258), with the press section (MIP-1264).
 *
 * TODO(copy): MIP-1258. Every sentence here is a DRAFT for Ken to read before the page is merged.
 * The Japanese is machine-written and needs the same read. `placeholder` strings are shown on the
 * page on purpose: Ken supplies the founder's name and bio, and the page must not be merged while
 * they are still there. The page has no photo.
 *
 * Truth rules:
 *  - "Built by one person": Ken approved saying so (task 2242, 2026-12-13).
 *  - Genos AI changes work only after approval, and its answers link their sources (the home
 *    page's own wording). A connected app writes at once, within the access it was given; the
 *    page says so wherever it speaks of approval.
 *  - Connecting Claude needs the Core plan or above.
 *  - Never "use only Genos": other tools stay; /compare says how they sit side by side.
 *  - No customer, user count, funding or company claim.
 */

export interface AboutNode {
    kind: "chat" | "note" | "task";
    name: string;
    state: string;
}

export interface AboutPrinciple {
    id: "connected" | "sources" | "approval";
    title: string;
    text: string;
}

export interface AboutCopy {
    title: string;
    lead: string;
    whyTitle: string;
    whySub: string;
    apartTitle: string;
    apartText: string;
    linkedTitle: string;
    linkedText: string;
    nodes: AboutNode[];
    principlesTitle: string;
    principles: AboutPrinciple[];
    /** Said under the approval principle: what it does not cover. */
    approvalScope: string;
    besideText: string;
    besideLink: string;
    whoTitle: string;
    whoSub: string;
    placeholder: string;
    namePlaceholder: string;
    bioPlaceholder: string;
    reachTitle: string;
    emailLabel: string;
    formLabel: string;
    formValue: string;
    linkedinLabel: string;
    linkedinValue: string;
    press: {
        title: string;
        sub: string;
        logos: string;
        logoLight: string;
        logoDark: string;
        logoMark: string;
        download: string;
        downloadShot: string;
        shots: string;
        shotsNote: string;
        shotItems: Array<{ name: ShotName; label: string }>;
        about: string;
        short: string;
        long: string;
        shortText: string;
        longText: string[];
        copy: string;
        copied: string;
        copyFailed: string;
        rules: string;
        ruleItems: Array<{ ok: boolean; text: string }>;
        bio: string;
        contact: string;
    };
}

export const ABOUT_COPY: Record<Lang, AboutCopy> = {
    en: {
        title: "About Genos",
        lead: "A workspace that keeps the reason next to the work. Built by one person.",
        whyTitle: "The task was easy to find. The reason behind it was not.",
        whySub: "The information was never missing. The connections were.",
        apartTitle: "Apart",
        apartText: "Each tool remembers its own part.",
        linkedTitle: "In Genos",
        linkedText: "The path stays with the work.",
        nodes: [
            { kind: "chat", name: "Chat", state: "Discussed" },
            { kind: "note", name: "Note", state: "Decided" },
            { kind: "task", name: "Task", state: "Done" },
        ],
        principlesTitle: "Principles",
        principles: [
            {
                id: "connected",
                title: "Stays connected",
                text: "A task made from a chat keeps the thread.",
            },
            {
                id: "sources",
                title: "Shows sources",
                text: "Genos AI links what its answer draws on.",
            },
            {
                id: "approval",
                title: "You approve",
                text: "Genos AI changes your work only after your yes.",
            },
        ],
        approvalScope: "Apps you connect, such as Claude, act with the access you gave them.",
        besideText: "Keep Slack, Notion and Jira.",
        besideLink: "Genos next to them",
        whoTitle: "Who builds it",
        whoSub: "One person designs, builds and runs Genos.",
        placeholder: "Placeholder",
        namePlaceholder: "Founder's name",
        bioPlaceholder: "Two or three lines of founder bio.",
        reachTitle: "Reach a person",
        emailLabel: "Email",
        formLabel: "Contact form",
        formValue: "We reply by email",
        linkedinLabel: "LinkedIn",
        linkedinValue: "Founder",
        press: {
            title: "Press and brand",
            sub: "Logos, screenshots and ready-made text for writers and partners.",
            logos: "Logo",
            logoLight: "On light",
            logoDark: "On dark",
            logoMark: "Mark",
            download: "PNG",
            downloadShot: "Download",
            shots: "Screenshots",
            shotsNote: "Sample data from the demo workspace.",
            shotItems: [
                { name: "ask", label: "Ask" },
                { name: "board", label: "Board" },
                { name: "note", label: "Note" },
                { name: "chat", label: "Chat" },
                { name: "record", label: "Activity" },
                { name: "approval", label: "Approval" },
            ],
            about: "About Genos, to quote",
            short: "Short",
            long: "Long",
            shortText:
                "Genos keeps a team's chat, tasks and notes connected, so the reason behind a task can be found. The built-in Genos AI links its sources and changes your work only after you approve. Connected apps such as Claude (Core plan and up) act with the access you give. Built by one person.",
            longText: [
                "Genos is a workspace for chat, tasks and notes. A task made from a chat thread keeps that thread, and notes stay with the work they support, so people can open the reason behind a piece of work instead of hunting for it.",
                "Genos AI, built into the workspace, searches what you already have access to. Its answers show the threads, notes and tasks they draw on as links, and it changes your work only after you approve. You can also connect Claude (Core plan and up), which acts with the access you give it. The tasks, comments and notes it writes stay in Genos, marked in their history, and you can edit or delete them.",
                "Genos can sit next to Slack, Notion and Jira: Claude reaches them through their own connectors. Genos is built by one person and runs in the web browser. There is a demo at genosai.dev that needs no sign-up.",
            ],
            copy: "Copy",
            copied: "Copied",
            copyFailed: "Select the text to copy",
            rules: "Using the logo",
            ruleItems: [
                { ok: true, text: "Use the files as they are" },
                { ok: true, text: "Leave clear space around" },
                { ok: false, text: "No recolouring or stretching" },
                { ok: false, text: "No implied endorsement" },
            ],
            bio: "Founder bio",
            contact: "Press enquiry",
        },
    },
    ja: {
        title: "Genosについて",
        lead: "仕事と、その理由を、いっしょに残すワークスペース。一人で開発しています。",
        whyTitle: "タスクは見つかる。でも、その理由が見つからない。",
        whySub: "情報はありました。欠けていたのは、つながりです。",
        apartTitle: "ばらばら",
        apartText: "ツールは自分の分だけを覚えています。",
        linkedTitle: "Genosでは",
        linkedText: "経緯が仕事に残ります。",
        nodes: [
            { kind: "chat", name: "チャット", state: "話した" },
            { kind: "note", name: "ノート", state: "決めた" },
            { kind: "task", name: "タスク", state: "完了" },
        ],
        principlesTitle: "大切にしていること",
        principles: [
            {
                id: "connected",
                title: "つながる",
                text: "チャットから作ったタスクは、元のスレッドを保ちます。",
            },
            {
                id: "sources",
                title: "出典を示す",
                text: "Genos AIの回答には、元になった情報へのリンクがつきます。",
            },
            {
                id: "approval",
                title: "承認してから",
                text: "Genos AIは、承認するまで何も変更しません。",
            },
        ],
        approvalScope: "Claudeなど接続したアプリは、与えた権限の範囲で操作します。",
        besideText: "Slack・Notion・Jiraはそのままで。",
        besideLink: "並べて使う方法",
        whoTitle: "作っている人",
        whoSub: "設計・開発・運営を一人で行っています。",
        placeholder: "未記入",
        namePlaceholder: "開発者の名前",
        bioPlaceholder: "開発者の自己紹介を2〜3行。",
        reachTitle: "人に連絡する",
        emailLabel: "メール",
        formLabel: "お問い合わせフォーム",
        formValue: "メールでお返事します",
        linkedinLabel: "LinkedIn",
        linkedinValue: "開発者",
        press: {
            title: "プレス・ブランド素材",
            sub: "記事を書く方やパートナー向けの、ロゴ・画面・紹介文です。",
            logos: "ロゴ",
            logoLight: "明るい背景",
            logoDark: "暗い背景",
            logoMark: "マーク",
            download: "PNG",
            downloadShot: "ダウンロード",
            shots: "画面",
            shotsNote: "デモ用ワークスペースのサンプルデータです。",
            shotItems: [
                { name: "ask", label: "質問" },
                { name: "board", label: "ボード" },
                { name: "note", label: "ノート" },
                { name: "chat", label: "チャット" },
                { name: "record", label: "履歴" },
                { name: "approval", label: "承認" },
            ],
            about: "紹介文（引用できます）",
            short: "短い版",
            long: "長い版",
            shortText:
                "Genosは、チームのチャット・タスク・ノートがつながるワークスペースです。仕事の理由を、仕事といっしょに確認できます。組み込みのGenos AIは出典を示し、承認してから変更します。接続したClaude（Coreプラン以上）は、与えた権限の範囲で操作します。一人で開発しています。",
            longText: [
                "Genosは、チャット・タスク・ノートのためのワークスペースです。チャットのスレッドから作ったタスクは元のスレッドを保ち、ノートは関連する仕事のそばに残ります。理由を探し回らずに、仕事から直接たどれます。",
                "組み込みのGenos AIは、利用者がアクセスできる情報を検索します。回答には元になったスレッド・ノート・タスクへのリンクがつき、承認するまで何も変更しません。Claudeを接続することもでき（Coreプラン以上）、Claudeは与えた権限の範囲で操作します。Claudeが書いたタスク・コメント・ノートはGenosに残り、履歴に印がつき、編集や削除ができます。",
                "GenosはSlack・Notion・Jiraと並べて使えます。Claudeがそれぞれのコネクタを通じて各ツールにアクセスします。Genosは一人で開発しているWebブラウザ向けのサービスです。genosai.devで、登録不要のデモを試せます。",
            ],
            copy: "コピー",
            copied: "コピーしました",
            copyFailed: "テキストを選択してコピーしてください",
            rules: "ロゴの使い方",
            ruleItems: [
                { ok: true, text: "ファイルをそのまま使う" },
                { ok: true, text: "周りに余白をとる" },
                { ok: false, text: "色や縦横比を変えない" },
                { ok: false, text: "公認・推薦と誤解させない" },
            ],
            bio: "開発者の紹介",
            contact: "取材のお問い合わせ",
        },
    },
};
