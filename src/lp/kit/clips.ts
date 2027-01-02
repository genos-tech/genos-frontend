import type { Lang } from "../lpLang";

/**
 * The short clips the public pages show (MIP-3219): real screens of Genos and of Claude, 7 to 13
 * seconds, without sound, with a few English words in the picture. One film for both languages.
 *
 * The files are `public/lp/clips/<name>.mp4`, with a still at two sizes (`<name>.webp`, 800 wide,
 * and `<name>@2x.webp`, 1600 wide). `scripts/lp-clips.mjs` makes them from the video pipeline's
 * output; `lpClipsMIP3219.test.tsx` fails when one is missing or too heavy.
 *
 * The text says what happens in the clip. It is the still's alt text and the title of the large
 * view, so it must be true of the film: check it when a clip is filmed again.
 */
export const CLIPS = {
    // The top of the home page (MIP-4202): its own short loop, beside the film below.
    "hero-loop": {
        en: "Claude's question waits in the Genos Inbox, and one click answers it",
        ja: "Claudeからの質問がGenosのインボックスに届き、ワンクリックで答える",
    },
    // "Watch one job from start to finish", further down the home page: the start of its film.
    "one-job": {
        en: "Claude Code gets an ordinary development job, and its task appears in Genos",
        ja: "Claude Codeにいつもの開発の仕事を頼むと、そのタスクがGenosに現れる",
    },
    // Claude and Genos
    "claude-records": {
        en: "Claude Code plans a launch, and the tasks appear in Genos with Claude's mark",
        ja: "Claude Codeがローンチを計画すると、タスクがClaudeの印つきでGenosに現れる",
    },
    "who-wrote-what": {
        en: "A task's history: Claude's entries have a mark, yours do not",
        ja: "タスクの履歴。Claudeの記録には印が付き、自分の記録には付かない",
    },
    "decision-reason": {
        en: "A decision note in Genos: what was decided, why, and who said yes",
        ja: "Genosの決定ノート。決めたこと、理由、承認した人がわかる",
    },
    "next-session": {
        en: "A new Claude Code session answers from the decision saved in Genos",
        ja: "新しいClaude Codeのセッションが、Genosに保存された決定をもとに答える",
    },
    "teammate-finds": {
        en: "A few minutes later, a teammate's Claude explains the decision you saved",
        ja: "数分後、チームメイトのClaudeが、あなたの保存した決定の理由を答える",
    },
    "two-agents": {
        en: "Two Claude Code sessions each write a note on one task, the task shows two marks, and its comments hold both notes in one thread",
        ja: "2つのClaude Codeセッションが同じタスクにそれぞれメモを書くと、タスクに2つの印が付き、コメントには両方のメモがひとつのスレッドに並ぶ",
    },
    "you-choose": {
        en: "Choose the teams an app may use, leave deleting off, and end access any time",
        ja: "アプリに使わせるチームを選ぶ。削除は最初からオフで、接続はいつでも解除できる",
    },
    "claude-connect": {
        en: "Install the Genos plugin in Claude Code, sign in, and press Allow",
        ja: "Claude CodeにGenosプラグインを入れ、サインインして「許可」を押す",
    },
    "claude-setup": {
        en: "/genos:setup shows the rules in full and saves them after you say yes",
        ja: "/genos:setup がルールの全文を見せ、「yes」と答えると保存する",
    },
    "claude-catchup": {
        en: "/genos:catchup lists what needs you today, then the first task opens in Genos",
        ja: "/genos:catchup が今日の対応をまとめ、最初のタスクをGenosで開く",
    },
    "claude-plan": {
        en: "One line to Claude Code becomes a plan in Genos, shown on the line map",
        ja: "Claude Codeへの1行が、Genosの計画になり、ラインマップに表示される",
    },
    "claude-bug": {
        en: "A bug in plain words becomes a Genos task with steps, and Claude comments on it",
        ja: "ふつうの言葉で伝えた不具合が、手順つきのタスクになり、Claudeがコメントを残す",
    },
    "claude-add-connector": {
        en: "Copy the Genos address, add it in Claude, and press Allow",
        ja: "Genosのアドレスをコピーし、Claudeに追加して「許可」を押す",
    },
    "claude-one-request": {
        en: "Claude finds the decision note in Genos and keeps it up to date",
        ja: "ClaudeがGenosの決定ノートを見つけ、最新の状態に保つ",
    },
    // Genos AI
    "asks-first": {
        en: "Genos AI shows the new due date and changes it only after you approve",
        ja: "Genos AIが新しい締切を示し、承認するとはじめて変更する",
    },
    "thread-to-plan": {
        en: "Genos AI drafts a milestone with tasks from a chat thread, and you approve it once",
        ja: "Genos AIがスレッドからマイルストーンとタスクを作り、1回の承認で反映する",
    },
    "answer-check": {
        en: "Genos AI answers in plain words, and a source opens the task behind it",
        ja: "Genos AIがふつうの言葉で答え、出典を押すと元のタスクが開く",
    },
    // Task graph
    "line-map": {
        en: "Move one due date on the line map and the later finishes turn late. Undo takes it back",
        ja: "ラインマップで締切を1つ動かすと、後のタスクの終わりが遅れに変わる。元に戻せる",
    },
    runway: {
        en: "The runway shows which tasks have days to spare and which can start now",
        ja: "ランウェイで、余裕のあるタスクと、今すぐ始められるタスクがわかる",
    },
    workload: {
        en: "The workload view shows who has too much, and what is due when",
        ja: "作業量のビューで、担当が多すぎる人と、いつ何が締切かがわかる",
    },
    "graph-links": {
        en: "Link two tasks in the graph, and Genos marks the one that waits as blocked",
        ja: "グラフで2つのタスクをつなぐと、待つ側がブロック中になる",
    },
    "all-milestones": {
        en: "Every milestone of a project on one screen, on track or late",
        ja: "プロジェクトの全マイルストーンを1画面で。順調か遅れかがわかる",
    },
    "working-days": {
        en: "Turn Saturday on in the project profile, and the estimates follow",
        ja: "プロジェクトのプロフィールで土曜日をオンにすると、見積もりが変わる",
    },
    // Everyday work
    "thread-to-task": {
        en: "A chat thread becomes a task that stays linked to it",
        ja: "チャットのスレッドが、リンクしたままタスクになる",
    },
    "write-together": {
        en: "Two people write in the same note at the same time",
        ja: "2人が同じノートを同時に書く",
    },
    "find-anything": {
        en: "Press Cmd K, search chats, tasks and notes, and open one without leaving the page",
        ja: "Cmd Kでチャット・タスク・ノートを検索し、今のページのまま開く",
    },
    "day-ready": {
        en: "A morning plan on a schedule lands in the Inbox with what to start with",
        ja: "毎朝の予定が受信箱に届き、最初にやることがわかる",
    },
    "dashboard-updates": {
        en: "A project dashboard shows new numbers after each run",
        ja: "プロジェクトのダッシュボードが、実行のたびに新しい数字になる",
    },
    "message-back": {
        en: "Set a reminder on a message, and it comes back in the Inbox",
        ja: "メッセージにリマインドを設定すると、受信箱に戻ってくる",
    },
    "table-or-board": {
        en: "The same tasks as a table and as a board, where a card is dragged to Closed",
        ja: "同じタスクを表とボードで表示し、カードをClosedへ動かす",
    },
    "plan-today": {
        en: "Start today's list in To-Do, add lines, and tick one off",
        ja: "To-Doで今日のリストを始め、項目を足して、チェックを付ける",
    },
    // How to
    "howto-first-project": {
        en: "Make a project, add a task, and choose who and when",
        ja: "プロジェクトを作り、タスクを足し、担当と締切を選ぶ",
    },
    "howto-ask": {
        en: "Type @ for a person and # for a project, then ask",
        ja: "@で人、#でプロジェクトを指定して質問する",
    },
    "howto-report": {
        en: "Open Schedules, add a report, run it, and read it in the Inbox",
        ja: "スケジュールを開き、レポートを追加して実行し、受信箱で読む",
    },
    "howto-skill": {
        en: "Type /, pick a skill, then ask",
        ja: "「/」を入力し、スキルを選んで質問する",
    },
    "howto-link": {
        en: "Rest on a task, drag its handle to the next task, and the two are linked",
        ja: "タスクにカーソルを合わせ、ハンドルを次のタスクへドラッグするとつながる",
    },
    "howto-invite": {
        en: "Open Team Profile, type the emails, and send the invites",
        ja: "チームプロフィールを開き、メールアドレスを入力して招待を送る",
    },
    "howto-import": {
        en: "Choose a CSV file, check the columns, and import the tasks",
        ja: "CSVファイルを選び、列を確認して、タスクを取り込む",
    },
    "howto-share": {
        en: "Share one project with a connected team: they accept, and see only that project",
        ja: "接続済みのチームに1つのプロジェクトを共有。相手は承認し、それだけが見える",
    },
} satisfies Record<string, Record<Lang, string>>;

export type ClipName = keyof typeof CLIPS;

export const CLIP_NAMES = Object.keys(CLIPS) as ClipName[];

/** Every clip is filmed at this shape; the still is half as wide at 1x. */
export const CLIP_SIZE = { width: 1600, height: 900 } as const;

/** A film with sound that a clip leads to. It plays in the large view, only when asked. */
export type Film = {
    src: string;
    poster: string;
    /** As shown on its button. */
    length: string;
    title: Record<Lang, string>;
    /** The music's licence (CC BY 4.0) asks for this wherever the film plays. */
    music: {
        work: string;
        by: string;
        site: string;
        siteUrl: string;
        licence: string;
        licenceUrl: string;
    };
};

const INSPIRED: Film["music"] = {
    work: "Inspired",
    by: "Kevin MacLeod",
    site: "incompetech.com",
    siteUrl: "https://incompetech.com",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
};

/** The home page's main film (MIP-4202). The files come from `scripts/lp-clips.mjs --film hero`. */
export const HERO_FILM: Film = {
    src: "/lp/film/hero.mp4",
    poster: "/lp/film/hero.webp",
    length: "1:02",
    title: {
        en: "What Genos does, in one minute",
        ja: "Genosにできることを、1分で",
    },
    music: INSPIRED,
};

/** One job followed from start to finish, in its own section (`scripts/lp-clips.mjs --film one-job`). */
export const ONE_JOB_FILM: Film = {
    src: "/lp/film/one-job.mp4",
    poster: "/lp/film/one-job.webp",
    length: "0:53",
    title: {
        en: "One job, from start to finish",
        ja: "ひとつの仕事を、最初から最後まで",
    },
    music: INSPIRED,
};

export const clipBase = (name: ClipName) => `/lp/clips/${name}`;
