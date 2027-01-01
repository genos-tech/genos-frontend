import type { Lang } from "../lpLang";

/**
 * The blocks that left the home page in MIP-4208, shown on the Features page, moved and not
 * rewritten: the example of a decision, one workspace, ask Genos AI (with the line about apps you
 * connect yourself, from "How Genos AI behaves"), works over MCP and catch-up.
 *
 * Same truth rules as `copy/home.ts`: anything not live says "coming", the tool count is a floor
 * (`{tools}`), and the examples are the demo workspace's own story.
 */

export type LineKind = "chat" | "note" | "task";

export type FeaturesMoreCopy = {
    line: {
        label: string;
        items: Array<{ kind: LineKind; tag: string; what: string; where: string }>;
    };
    workspace: {
        kicker: string;
        title: string;
        sub: string;
        groups: Array<{
            key: "chat" | "tasks" | "note";
            title: string;
            points: string[];
        }>;
    };
    receipts: {
        kicker: string;
        title: string;
        sub: string;
        points: string[];
        /** Apps you connect yourself act without the approval Genos AI asks for. */
        connected: string;
    };
    mcp: {
        kicker: string;
        title: string;
        sub: string;
        points: string[];
        clients: Array<{ name: string; state: string; coming?: boolean }>;
        link: string;
    };
    secretary: {
        kicker: string;
        title: string;
        sub: string;
        points: Array<{ text: string; coming?: boolean; plan?: string }>;
        privacy: string;
    };
    coming: string;
};

export const FEATURES_MORE_COPY: Record<Lang, FeaturesMoreCopy> = {
    ja: {
        line: {
            label: "ひとつの決定がたどった経緯（例）",
            items: [
                {
                    kind: "chat",
                    tag: "議論",
                    what: "マーケは CSS だけで行く方向。難しいのはドロワーだけ",
                    where: "スパイク調査タスクのコメント",
                },
                {
                    kind: "note",
                    tag: "決定",
                    what: "マーケティングページでは framer-motion を使わない",
                    where: "同じタスクの「決定事項」",
                },
                {
                    kind: "task",
                    tag: "反映",
                    what: "ナビは CSS のドロワーで実装。800バイト（framer-motion は40KB）",
                    where: "全体チャットで共有されたナビのPR",
                },
            ],
        },
        workspace: {
            kicker: "ひとつのワークスペース",
            title: "チャット、タスク、ノートが、たがいにつながっています。",
            sub: "チャットで決まったことをドキュメントに写し、さらにチケットに写す。その手間はもういりません。Genosではスレッド・ノート・タスクが互いにリンクしているので、翌月になっても経緯をたどれます。",
            groups: [
                {
                    key: "chat",
                    title: "そのまま仕事になるチャット",
                    points: [
                        "チャンネル・スレッド・DM。メンション、リアクション、カスタム絵文字やGIFも",
                        "スレッドからタスクを作成。タスクには元のスレッドへのリンクが残ります",
                        "チャットのピン留め、メッセージのフラグ、検索で過去の決定を見つけられます",
                    ],
                },
                {
                    key: "tasks",
                    title: "理由を忘れないタスク",
                    points: [
                        "テーブル・ボード・ダッシュボード。スプリントとマイルストーン",
                        "依存関係、プロジェクトごとのカスタム項目、保存できるフィルター",
                        "変更はタスクの履歴に残り、ブランチ名にタスクIDを含むGitHubのPRは自動でひも付きます",
                    ],
                },
                {
                    key: "note",
                    title: "みんなで同時に書けるノート",
                    points: [
                        "リアルタイム共同編集、フォルダ、共有、版の復元",
                        "タスクノートとチャットノートが、説明している仕事のすぐ隣に",
                        "Markdownの取り込みと書き出し",
                    ],
                },
            ],
        },
        receipts: {
            kicker: "Genos AIに聞く",
            title: "確かめられる答え。承認してから動く変更。",
            sub: "ワークスペースに組み込まれたGenos AIは、あなたが閲覧できるチャット・タスク・ノート・ToDoを検索します。回答には、根拠にしたスレッド・ノート・タスクが開けるリンクで表示されます。提案はひとつずつ、あなたが承認するまで何も変わりません。",
            points: [
                "Genos AIの回答では、根拠にしたスレッド・ノート・タスクをその場で開いて確認できます",
                "提案して、待つ。変更はCoreから、複数タスクの計画はProから。承認後にだけ実行されます",
                "Genos AIは表示言語で回答します。別の言語を指定すれば、その言語で答えます。画面は7言語に対応しています",
            ],
            connected:
                "Genos AIは、あなたが承認したあとにだけ変更します。自分で接続したアプリ（Claudeなど）は、あなたが許可した範囲で動きます。",
        },
        mcp: {
            kicker: "MCPで接続",
            title: "Claudeから、Genosを使う。",
            sub: "一度つなげば、普段使っているAIアシスタントがあなたのプロジェクトを読み、最新に保ちます。状況のまとめ、今日の計画、タスクの更新、ノートの作成。許可する範囲は、あなたが決めます。",
            points: [
                "タスク、マイルストーン、スプリント、ノート、チャット、To-Do、カレンダー、スケジュール、GitHubのPRを扱う{tools}以上のツール",
                "Genosアカウントでサインイン（OAuth）。キーのコピーは不要で、接続は設定画面でいつでも確認・解除できます",
                "接続したアプリに許可する範囲は、あなたが選べます。読み取りと変更。許可した範囲では、承認なしですぐに書き込みます（承認を求めるのはGenos AIです）。削除は別途許可が必要です",
            ],
            clients: [
                { name: "Claude", state: "コネクタとして利用可能" },
                { name: "ChatGPT", state: "対応予定", coming: true },
            ],
            link: "すべてのツールを見る",
        },
        secretary: {
            kicker: "状況のまとめ",
            title: "追いかけるのは、Genosの仕事。",
            sub: "コメント、変更、新しいリンク。あなたの仕事で起きたことをGenosが追いかけ、大事なことだけを伝えます。進捗の報告は、Genosが下書きします。",
            points: [
                {
                    text: "接続したAIアプリに「状況を教えて」と頼むだけで、他の人の動き・あなた待ちのこと・あなたが待っていることを一度に",
                },
                { text: "何が大事かは、主に実際の動きから判断します。優先度の項目は参考程度です" },
                {
                    text: "決まった時間に受信箱へレポート。使ったAIクレジットを表示し、ワンクリックで止められます",
                    plan: "Core以上",
                },
                { text: "スキル：よく使う指示を保存して、スケジュールで実行", plan: "Core以上" },
                { text: "チャットの返信下書き。送信するのはあなた", plan: "Core以上" },
            ],
            privacy:
                "AIアプリがどの項目に触れたかというGenosの記録は、あなただけが見られます。オフにすれば削除されます。",
        },
        coming: "近日公開",
    },
    en: {
        line: {
            label: "How one decision happened (example)",
            items: [
                {
                    kind: "chat",
                    tag: "Discussed",
                    what: "Leaning toward CSS-only for marketing; the drawer is the tricky part",
                    where: "Comments on the spike task",
                },
                {
                    kind: "note",
                    tag: "Decided",
                    what: "No framer-motion on the marketing pages",
                    where: "The same task's Decision section",
                },
                {
                    kind: "task",
                    tag: "Applied",
                    what: "The nav ships with a CSS drawer: 800 bytes, not 40 KB",
                    where: "Nav PR shared in the general chat",
                },
            ],
        },
        workspace: {
            kicker: "One workspace",
            title: "Chat, tasks and notes that link to each other.",
            sub: "No more copying a decision from chat into a doc, then into a ticket. In Genos the thread, the note and the task point at each other, so the context is still there next month.",
            groups: [
                {
                    key: "chat",
                    title: "Chat that turns into work",
                    points: [
                        "Channels, threads and DMs with mentions, reactions, custom emoji and GIFs",
                        "Create a task from a thread; the task keeps a link back",
                        "Pin chats, flag messages and search to find old decisions",
                    ],
                },
                {
                    key: "tasks",
                    title: "Tasks that remember why",
                    points: [
                        "Table, board and dashboard views, sprints and milestones",
                        "Dependencies, per-project custom fields and saved filters",
                        "Task changes are kept in its history; a GitHub PR whose branch name includes the task id links to it automatically",
                    ],
                },
                {
                    key: "note",
                    title: "Notes everyone edits at once",
                    points: [
                        "Real-time co-editing, folders, sharing and version restore",
                        "Task notes and chat notes sit next to the work they explain",
                        "Import and export Markdown",
                    ],
                },
            ],
        },
        receipts: {
            kicker: "Ask Genos AI",
            title: "Answers you can check. Changes you approve.",
            sub: "Genos AI, built into the workspace, searches the chats, tasks, notes and to-dos you already have access to. Its answers show the threads, notes and tasks they draw on as links you can open, and it changes nothing until you approve each proposal.",
            points: [
                "In Genos AI's answers, you can open the threads, notes and tasks they draw on",
                "It proposes, then waits: changes start on Core, multi-task plans on Pro, and nothing is saved until you approve",
                "Genos AI answers in your interface language, or in another language if you ask. The app comes in 7 languages",
            ],
            connected:
                "Genos AI changes your work only after you approve. Apps you connect yourself, such as Claude, act with the access you gave them.",
        },
        mcp: {
            kicker: "Works over MCP",
            title: "Use Genos from Claude.",
            sub: "Connect once, and the assistant you already use can read your projects and keep them current: catch you up, plan your day, update a task, write a note. You decide what access it has.",
            points: [
                "More than {tools} tools for tasks, milestones, sprints, notes, chats, to-dos, calendar, schedules and GitHub pull requests",
                "Sign in with your Genos account (OAuth): no keys to copy, and every connection is listed in Settings, where you can end it",
                "You choose what a connected app may do: read, or write. It writes at once with the access you gave it (Genos AI is the one that asks first). Deleting needs a separate opt-in.",
            ],
            clients: [
                { name: "Claude", state: "Available as a connector" },
                { name: "ChatGPT", state: "Planned", coming: true },
            ],
            link: "See every tool",
        },
        secretary: {
            kicker: "Catch-up",
            title: "It keeps track, so you don't have to.",
            sub: "Comments, changes, new links: Genos follows what happens on your work and tells you what matters. Genos drafts the update for you.",
            points: [
                {
                    text: "Ask your connected AI app to catch you up: what others did on your items, what's waiting on you, what you're waiting on",
                },
                {
                    text: "Importance comes mostly from real activity; priority fields are only a hint",
                },
                {
                    text: "Reports in your Inbox on your schedule, with the AI credits used shown and a one-click off",
                    plan: "Core and up",
                },
                {
                    text: "Skills: save an instruction and run it on a schedule",
                    plan: "Core and up",
                },
                { text: "Reply drafts in chat; you press send", plan: "Core and up" },
            ],
            privacy:
                "The record of which items your AI apps touched is visible only to you. Turn it off and it's deleted.",
        },
        coming: "Coming",
    },
};
