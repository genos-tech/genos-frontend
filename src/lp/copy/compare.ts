import type { Lang } from "../lpLang";

/**
 * /compare copy, English and Japanese (MIP-1254): Genos next to Slack, Notion and Jira.
 *
 * Framing (Ken, 2026-12-06): one page, "Genos next to Slack, Notion and Jira". Genos works
 * alongside them through Claude and each tool's own connector. Never "X alternative", never
 * "use only Genos", never "replace".
 *
 * Truth rules for this file:
 *  - What another product does comes only from that vendor's own public page, read on
 *    CHECKED_ON. Each source is listed in `sources` and shown on the page with the date.
 *    No prices, no plan limits (they change), no superlatives.
 *  - What Genos does is what the product does today, checked against the code: the Claude
 *    connection needs Core or above (genos-api `TIER_QUOTAS` `mcp_enabled`); a task made from a
 *    chat thread keeps the thread (`Task.thread_id`); what a connected app writes carries a mark;
 *    search shows a new item after the next index pass (about ten minutes), never "instantly";
 *    Genos does not sync with or import from Slack (see /migrate).
 *  - Genos has no direct link to Slack, Notion or Jira. The bridge is Claude, with each tool's
 *    connector added by the person, and it acts only when asked in a conversation.
 *  - ChatGPT is not named (planned only); no other AI app is named.
 *  - Inline markup, parsed by ComparePage: **bold** and [label](/path) or [label](https://...).
 *
 * `TODO(copy): MIP-1254` marks the wording Ken has to read before this page is merged.
 * The Japanese text is machine-written from the English and needs the same read.
 */

/** The day every fact about another product was read on its vendor's page. */
export const CHECKED_ON = "2026-12-06";

export interface CompareTool {
    /** Stable id, also the section anchor. */
    id: "slack" | "notion" | "jira";
    name: string;
    /** What the tool is built for, from its own pages. */
    builtFor: string;
    /** Its connector for Claude, from its own pages and Claude's connector directory. */
    withClaude: string;
    /** Where Genos sits next to it. */
    genosNext: string;
    /** An optional one-line note under the card (Linear under Jira). */
    note?: string;
}

export interface CompareCopy {
    title: string;
    /** TODO(copy): MIP-1254 */
    lead: string;
    flowHeading: string;
    flowLead: string;
    flowSteps: Array<{ title: string; body: string }>;
    flowNote: string;
    toolsHeading: string;
    toolsLead: string;
    labels: { builtFor: string; withClaude: string; genosNext: string };
    tools: CompareTool[];
    genosHeading: string;
    genosItems: string[];
    stayHeading: string;
    stayItems: string[];
    limitsHeading: string;
    limits: string[];
    sourcesHeading: string;
    sourcesLead: string;
    nextHeading: string;
    nextLinks: Array<{ to: string; label: string }>;
}

/** The vendor pages each claim above was read on. Shown on the page, in both languages. */
export const SOURCES: Array<{ label: string; href: string }> = [
    { label: "Slack: features", href: "https://slack.com/features" },
    { label: "Slack: canvas", href: "https://slack.com/features/canvas" },
    { label: "Slack: lists", href: "https://slack.com/features/task-list" },
    { label: "Slack: MCP server", href: "https://docs.slack.dev/ai/slack-mcp-server" },
    { label: "Notion: docs", href: "https://www.notion.com/product/docs" },
    { label: "Notion: projects", href: "https://www.notion.com/product/projects" },
    { label: "Notion: MCP", href: "https://developers.notion.com/docs/mcp" },
    { label: "Jira: features", href: "https://www.atlassian.com/software/jira/features" },
    {
        label: "Atlassian: remote MCP server",
        href: "https://support.atlassian.com/atlassian-ai-gateway/docs/get-started-with-the-atlassian-remote-mcp-server/",
    },
    { label: "Linear: MCP", href: "https://linear.app/docs/mcp" },
    { label: "Claude: connectors directory", href: "https://claude.com/connectors" },
];

export const COMPARE_COPY: Record<Lang, CompareCopy> = {
    en: {
        title: "Genos next to Slack, Notion and Jira",
        lead: "Keep the tools your team already uses. Genos is the place where your team's decisions, tasks and the reasons behind them are written down, by you or by a connected Claude. Claude can also reach Slack, Notion and Jira through their own connectors, so it can carry a decision from one to the other when you ask. TODO(copy): MIP-1254",
        flowHeading: "How they work together",
        flowLead:
            "Genos has no direct link to Slack, Notion or Jira. The link is Claude, with each tool's connector added by you.",
        flowSteps: [
            {
                title: "Work where you work now",
                body: "The discussion happens in a Slack thread, the spec lives in Notion, the issue sits in Jira.",
            },
            {
                title: "Ask Claude",
                body: "With those connectors added, you ask Claude to read the thread and the issue and to write down what was decided.",
            },
            {
                title: "It is recorded in Genos",
                body: "Claude writes a note with the decision, the reason and the date, and the task that follows, into a shared Genos project.",
            },
            {
                title: "A teammate finds it later",
                body: "A teammate, or their own Claude, finds the decision and its reason in Genos. Search shows a new item within about ten minutes.",
            },
        ],
        flowNote:
            "Claude acts only when you ask it in a conversation, and only with the access you gave each connector. What a connected app writes in Genos is marked, so you can tell it from what people typed.",
        toolsHeading: "What each tool is built for",
        toolsLead:
            "Each description below is taken from the tool's own pages. They do their jobs well; Genos is not trying to take their place.",
        labels: {
            builtFor: "Built for",
            withClaude: "With Claude",
            genosNext: "Genos next to it",
        },
        tools: [
            {
                id: "slack",
                name: "Slack",
                builtFor:
                    "Team conversation: channels, huddles, clips and messages, with canvases for documents and lists for tracking projects inside Slack.",
                withClaude:
                    "Slack has its own MCP server for searching, reading and sending messages, and Slack is in Claude's connector directory.",
                genosNext:
                    "Keep talking in Slack. When a thread ends in a decision, ask Claude to write it into Genos as a note and a task, so the reason is still there next month. Genos does not import or sync Slack messages.",
            },
            {
                id: "notion",
                name: "Notion",
                builtFor:
                    "Docs and wikis built from flexible blocks, and databases for projects and tasks with views such as boards, calendars and timelines.",
                withClaude:
                    "Notion's MCP lets an AI app such as Claude search a workspace, create and edit pages and manage databases. Notion is in Claude's connector directory.",
                genosNext:
                    "Keep your long documents and wikis in Notion. Use Genos for the team's running record: which decision was made, why, and which task came from it. Notion pages can be brought into Genos as Markdown when you want a copy.",
            },
            {
                id: "jira",
                name: "Jira",
                builtFor:
                    "Planning and tracking work with boards, lists, timelines and calendars, customizable workflows, automation and reports.",
                withClaude:
                    "Atlassian's remote MCP server lists Claude as a supported client and can search, create and update Jira work items with your existing permissions.",
                genosNext:
                    "Keep engineering work in Jira. Genos holds the discussion and the decision that led to an issue. Claude can read both and write what it learns into Genos.",
                note: "The same goes for other issue trackers such as Linear, which has its own MCP server for Claude.",
            },
        ],
        genosHeading: "What Genos adds",
        genosItems: [
            "**Chat, tasks and notes in one workspace.** A task made from a chat thread keeps the thread, so the discussion is one click away.",
            "**A record your connected Claude writes.** Genos asks Claude to put each decision in a note with the reason and the date. A later session, yours or a teammate's, can read what was saved.",
            "**Shared with the project, private where you choose.** Members of a project can find what was written there. Your personal notes and private projects stay private.",
            "**You can see who wrote what.** Changes made through Claude or another connected app are marked in task history, comments and note history.",
        ],
        stayHeading: "When you do not need Genos",
        stayItems: [
            'Your team\'s decisions already end up in one place everyone reads, and nobody asks "why did we do this?".',
            "You do not use Claude, or you do not want an AI app to write anything for your team.",
            "You need one tool's depth in its own field, such as Jira's workflows and reports or Notion's databases, and nothing more.",
        ],
        limitsHeading: "Good to know before you start",
        limits: [
            "Genos does not sync with Slack, Notion or Jira. Nothing moves between them unless you or Claude move it. See [Moving to Genos](/migrate) for what can be imported.",
            "Connecting Claude needs the Core plan or above. See [Pricing](/plans).",
            "Search shows a new item within about ten minutes. Opening a task or note shows it at once.",
            "Genos works with Claude today, on claude.ai, Claude Desktop and Claude Code.",
        ],
        sourcesHeading: "Sources",
        sourcesLead:
            "Facts about other products were read on their own pages on {date}. Products change; if something here is out of date, tell us through [Support](/support).",
        nextHeading: "Next",
        nextLinks: [
            { to: "/docs/connecting", label: "Connecting Genos to other tools" },
            { to: "/migrate", label: "Moving to Genos" },
            { to: "/developers", label: "MCP & developers" },
        ],
    },
    ja: {
        title: "Slack・Notion・Jira と並べて使う Genos",
        lead: "今のツールはそのまま使い続けられます。Genos は、チームの決定とタスク、そしてその理由を書き残す場所です。書くのはあなたでも、接続した Claude でもかまいません。Claude は Slack・Notion・Jira にもそれぞれのコネクタでつながるので、頼めば決定を一方から他方へ運べます。 TODO(copy): MIP-1254",
        flowHeading: "どう組み合わさるか",
        flowLead:
            "Genos は Slack・Notion・Jira と直接にはつながっていません。つなぐのは、あなたが各ツールのコネクタを追加した Claude です。",
        flowSteps: [
            {
                title: "いつもの場所で仕事をする",
                body: "議論は Slack のスレッドで、仕様は Notion で、課題は Jira で進みます。",
            },
            {
                title: "Claude に頼む",
                body: "それぞれのコネクタを追加した Claude に、スレッドと課題を読んで、決まったことを書き残すよう頼みます。",
            },
            {
                title: "Genos に記録される",
                body: "Claude が、決定・理由・日付を書いたノートと、続くタスクを、共有の Genos プロジェクトに書き込みます。",
            },
            {
                title: "あとでメンバーが見つける",
                body: "メンバーやそのメンバーの Claude が、Genos で決定と理由を見つけます。新しい内容が検索に出るまで、10分ほどかかります。",
            },
        ],
        flowNote:
            "Claude が動くのは、会話であなたが頼んだときだけで、各コネクタに許可した範囲に限られます。接続したアプリが Genos に書いた内容には印が付くので、人が入力した内容と見分けられます。",
        toolsHeading: "それぞれのツールの得意なこと",
        toolsLead:
            "下の説明は、各ツール自身のページから取っています。どれもそれぞれの役割をよく果たしており、Genos はその代わりを目指してはいません。",
        labels: {
            builtFor: "得意なこと",
            withClaude: "Claude との接続",
            genosNext: "Genos との並べ方",
        },
        tools: [
            {
                id: "slack",
                name: "Slack",
                builtFor:
                    "チームの会話。チャンネル、ハドルミーティング、クリップ、メッセージに加え、文書のための canvas と、Slack の中でプロジェクトを追うリストがあります。",
                withClaude:
                    "Slack には、メッセージの検索・閲覧・送信ができる独自の MCP サーバーがあり、Claude のコネクタ一覧にも載っています。",
                genosNext:
                    "会話は Slack のままで。スレッドで何かが決まったら、Claude に頼んで Genos にノートとタスクとして書き残せば、1か月後も理由が残ります。Genos は Slack のメッセージを取り込んだり同期したりはしません。",
            },
            {
                id: "notion",
                name: "Notion",
                builtFor:
                    "自由に組み合わせられるブロックで作る文書と Wiki、そしてボード・カレンダー・タイムラインなどで見られる、プロジェクトやタスクのデータベース。",
                withClaude:
                    "Notion の MCP を使うと、Claude などの AI アプリがワークスペースを検索し、ページを作成・編集し、データベースを扱えます。Notion は Claude のコネクタ一覧にも載っています。",
                genosNext:
                    "長い文書や Wiki は Notion のままで。Genos は、チームの日々の記録に使います。何が決まり、なぜそうしたか、そこからどのタスクが生まれたか。Notion のページは、必要なら Markdown として Genos に取り込めます。",
            },
            {
                id: "jira",
                name: "Jira",
                builtFor:
                    "ボード・リスト・タイムライン・カレンダーによる計画と進捗管理、カスタマイズできるワークフロー、自動化、レポート。",
                withClaude:
                    "Atlassian のリモート MCP サーバーは、対応クライアントに Claude を挙げており、あなたの今の権限のまま Jira の作業項目を検索・作成・更新できます。",
                genosNext:
                    "開発の作業は Jira のままで。Genos には、課題につながった議論と決定が残ります。Claude は両方を読み、分かったことを Genos に書き残せます。",
                note: "Linear など他の課題管理ツールも同じです。Linear にも Claude で使える独自の MCP サーバーがあります。",
            },
        ],
        genosHeading: "Genos が加えるもの",
        genosItems: [
            "**チャット・タスク・ノートが1つのワークスペースに。** チャットのスレッドから作ったタスクはスレッドを覚えているので、議論にすぐ戻れます。",
            "**接続した Claude が書く記録。** Genos は Claude に、決定ごとに理由と日付をノートに書くよう伝えます。あなたやメンバーの、のちのセッションで、保存された内容を読めます。",
            "**プロジェクトで共有、必要なところは非公開。** プロジェクトのメンバーは、そこに書かれた内容を見つけられます。個人のノートや非公開のプロジェクトは非公開のままです。",
            "**誰が書いたか分かる。** Claude など接続したアプリ経由の変更には、タスクの履歴・コメント・ノートの履歴で印が付きます。",
        ],
        stayHeading: "Genos がいらない場合",
        stayItems: [
            "チームの決定がすでに全員の読む1か所にまとまっていて、「なぜこうしたんだっけ」と聞かれることがない。",
            "Claude を使っていない、または AI アプリにチームのための記録を書かせたくない。",
            "Jira のワークフローとレポート、Notion のデータベースなど、1つのツールの専門的な機能だけが必要で、それ以上はいらない。",
        ],
        limitsHeading: "始める前に知っておきたいこと",
        limits: [
            "Genos は Slack・Notion・Jira と同期しません。あなたか Claude が動かさない限り、何も移りません。取り込めるものは [Genos への移行](/migrate) をご覧ください。",
            "Claude の接続には Core プラン以上が必要です。[料金](/plans) をご覧ください。",
            "新しい内容が検索に出るまで10分ほどかかります。タスクやノートを開けば、すぐに見られます。",
            "現在、Genos は Claude（claude.ai、Claude Desktop、Claude Code）に対応しています。",
        ],
        sourcesHeading: "出典",
        sourcesLead:
            "他の製品についての記述は、{date} に各社のページで確認したものです。製品は変わります。古くなっている点があれば、[サポート](/support)からお知らせください。",
        nextHeading: "次に読む",
        nextLinks: [
            { to: "/docs/connecting", label: "Genos と他のツールをつなぐ" },
            { to: "/migrate", label: "Genos への移行" },
            { to: "/developers", label: "MCP・開発者" },
        ],
    },
};
