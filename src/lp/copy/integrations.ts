import type { Lang } from "../lpLang";

/**
 * /integrations copy, Japanese and English (MIP-1253): what Genos connects to today, how to connect
 * it, and what is planned. DRAFT: Ken reads every sentence here in one batch (decision, 2026-12-06).
 * The Japanese is machine-written and is marked as such in the PR.
 *
 * Truth rules for this file:
 *  - Every claim is in the findings note "Findings: integrations page claims (MIP-1253) 2026-12-06"
 *    (task MIP-1253), each with the code path or document it was checked against. A claim without
 *    a row there does not belong in this file.
 *  - ChatGPT is "planned" and nothing more, until the directory listing is live (MIP-1548).
 *  - Menu names are the app's own labels (connectApp.ts, the manual). Vendor menu names are the
 *    ones Anthropic documents.
 *  - No claim about Slack, Notion or Jira beyond "no live connection; import from files".
 *  - Inline markup, parsed by IntegrationsPage: **bold**, `code`, [label](/path) or [label](/path#anchor).
 *  - `{mcp}` and `{mcpKey}` in a string are replaced by the page with the live addresses.
 *
 * `TODO(copy): MIP-1253` marks wording Ken has to read before this page is merged (never shown).
 */

export type IntegrationStatus = "live" | "planned";

export interface Integration {
    id: string;
    name: string;
    status: IntegrationStatus;
    summary: string;
    /** Numbered steps, when there are steps to follow. */
    steps?: string[];
    /** Plain facts that follow the steps. */
    facts?: string[];
    /** Where the setup steps and the reference are. */
    links: Array<{ to: string; label: string }>;
}

export interface IntegrationsCopy {
    title: string;
    /** TODO(copy): MIP-1253 */
    lead: string;
    statusLabel: Record<IntegrationStatus, string>;
    items: Integration[];
    importHeading: string;
    importBody: string;
    nextHeading: string;
    nextLinks: Array<{ to: string; label: string }>;
}

export const INTEGRATIONS_COPY: Record<Lang, IntegrationsCopy> = {
    en: {
        title: "Integrations",
        lead: "What Genos works with today, how to connect each one, and what is planned. Genos works next to the tools you already use. TODO(copy): MIP-1253",
        statusLabel: { live: "Available now", planned: "Planned" },
        items: [
            {
                id: "claude",
                name: "Claude",
                status: "live",
                summary:
                    "Connect Claude to Genos and it can work with your tasks, comments, notes, milestones, inbox, mentions, to-dos and calendar events. It works on claude.ai, Claude Desktop and Claude Code. You sign in to Genos; no API key is needed.",
                steps: [
                    "Open [Genos in the Claude directory](https://claude.ai/directory/connectors/genos). It is a Community connector. Press **Connect to Claude** or **Add**, whichever the page shows.",
                    "Sign in to Genos when Claude asks. Choose the team and what Claude may do (read, make changes, and deleting, which starts unticked), then press **Allow**.",
                ],
                facts: [
                    "Can't find Genos, or does your organization limit the directory? Add it as a custom connector instead: open **Plugins** (or **Customize**, then **Connectors**), press **Add**, then **Add custom connector**. Paste this address: `{mcp}`. Press **Continue**, then **Add**. Paste the whole address, including the path at the end.",
                    "Connecting an AI app needs the Core plan or above.",
                    "To disconnect, revoke the app under **Settings**, **Developer**, **Connected apps**.",
                ],
                links: [
                    {
                        to: "/developers#connect-an-ai-app",
                        label: "Steps for claude.ai, Claude Desktop and Claude Code",
                    },
                    { to: "/docs/connecting", label: "Connecting Genos to other tools" },
                ],
            },
            {
                id: "chatgpt",
                name: "ChatGPT",
                status: "planned",
                summary: "Planned: Genos is being listed in ChatGPT's directory.",
                links: [{ to: "/developers#mcp", label: "MCP and connected apps" }],
            },
            {
                id: "github",
                name: "GitHub",
                status: "live",
                summary:
                    "Link pull requests to tasks. The Genos GitHub App is read-only and has no code access: it sees only the repositories chosen when it is installed.",
                steps: [
                    "A team owner or editor installs the Genos GitHub App for the team, under **Settings**, **Integrations**.",
                    "Each person then authorizes it.",
                    "Paste a pull request link into a task's **Links** field to see its state and checks on the task.",
                ],
                facts: [
                    "A task you are assigned to can close itself when a pull request whose branch name contains the task ID is merged. This is a setting under **Settings**, **Tasks**.",
                    "A connected AI app can read pull requests on the Pro and Max plans.",
                ],
                links: [{ to: "/docs/tasks", label: "GitHub and Google Calendar in the manual" }],
            },
            {
                id: "google-calendar",
                name: "Google Calendar",
                status: "live",
                summary:
                    "Connect your Google account and Genos can add your tasks to your calendar. A connected AI app can read your calendar and, when you ask, create and change events.",
                steps: [
                    "Open **Settings**, **Integrations** and connect Google.",
                    "To add tasks with due dates to Google Calendar, turn on **Auto-sync task due dates** under **Settings**, **Tasks**.",
                ],
                facts: [
                    "Tasks arrive as all-day events. It works one way: deleting an event in Google does not change your tasks.",
                ],
                links: [{ to: "/docs/tasks", label: "GitHub and Google Calendar in the manual" }],
            },
            {
                id: "api",
                name: "REST API",
                status: "live",
                summary:
                    "Read and create projects and tasks from a script or another app, with an API key.",
                steps: [
                    "Open **Settings**, **Developer**, **API keys** and make a key. Choose Read or Read & write.",
                    "Send it in the header `Authorization: ApiKey <your key>`.",
                ],
                facts: [
                    "A key is shown once. It expires: after 90 days unless you choose another time, and never later than one year.",
                    "Each key may make 120 requests a minute.",
                    "The REST API works on every plan.",
                ],
                links: [
                    { to: "/developers#auth", label: "API reference for developers" },
                    { to: "/docs/api-keys", label: "API keys and webhooks, step by step" },
                ],
            },
            {
                id: "webhooks",
                name: "Webhooks",
                status: "live",
                summary:
                    "Genos tells your server when something happens. A team owner or editor adds a webhook under **Settings**, **Developer**, **Webhooks**, with a public https address.",
                facts: [
                    "Events: `task.created`, `task.updated`, `task.completed`, `task.rejected`, `task.comment_created` and `message.created`.",
                    "Every delivery is signed, so your server can check that it came from Genos.",
                    "`message.created` is sent only for the channels you choose. Direct messages are never sent.",
                ],
                links: [
                    { to: "/developers#webhooks", label: "Webhook reference" },
                    { to: "/docs/api-keys", label: "API keys and webhooks, step by step" },
                ],
            },
            {
                id: "mcp",
                name: "MCP with an API key",
                status: "live",
                summary:
                    "For an AI agent or a script that cannot sign in. Add Genos as an HTTP MCP server and send an API key.",
                steps: [
                    "Make an API key as above.",
                    "Add this address as an HTTP MCP server: `{mcpKey}`",
                    "Send the header `Authorization: ApiKey <your key>`. The scheme is the word ApiKey, not Bearer.",
                ],
                facts: ["MCP needs the Core plan or above."],
                links: [
                    {
                        to: "/developers#scripts-and-automation",
                        label: "MCP setup and the list of tools",
                    },
                ],
            },
        ],
        importHeading: "Slack, Notion and Jira",
        importBody:
            "These have no live connection to Genos. Notes and tasks can be imported from files: see [Moving to Genos](/migrate).",
        nextHeading: "Next",
        nextLinks: [
            { to: "/developers", label: "Developers: REST API, MCP tools and webhooks" },
            { to: "/docs", label: "Documentation" },
            { to: "/plans", label: "Plans" },
        ],
    },
    ja: {
        title: "連携",
        lead: "Genosが今つながるもの、それぞれの接続方法、予定されているもの。Genosは、いま使っているツールと並べて使えます。 TODO(copy): MIP-1253",
        statusLabel: { live: "利用できます", planned: "予定" },
        items: [
            {
                id: "claude",
                name: "Claude",
                status: "live",
                summary:
                    "ClaudeをGenosにつなぐと、タスク、コメント、ノート、マイルストーン、受信箱、メンション、To-Do、カレンダーの予定を扱えます。claude.ai、Claude Desktop、Claude Codeで使えます。Genosにサインインして接続するので、API キーは不要です。",
                steps: [
                    "[Claude のディレクトリにある Genos](https://claude.ai/directory/connectors/genos) を開きます。Community コネクタです。ページに表示される **Connect to Claude** または **Add** を押します。",
                    "Claudeに求められたらGenosにサインインします。チームと、Claudeに許可すること（読み取り、変更、削除。削除は最初はオフ）を選び、**許可** を押します。",
                ],
                facts: [
                    "Genos が見つからない、または組織がディレクトリを制限している場合は、カスタムコネクタとして追加します。**Plugins**（または **Customize** の **Connectors**）を開き、**Add**、**Add custom connector** の順に押し、次のアドレスを貼り付けます: `{mcp}`。**Continue**、**Add** の順に押します。末尾のパスまで含めて、アドレス全体を貼り付けてください。",
                    "AIアプリの接続には Core プラン以上が必要です。",
                    "接続を解除するには、**設定**、**Developer**、**接続済みアプリ** でアプリを取り消します。",
                ],
                links: [
                    {
                        to: "/developers#connect-an-ai-app",
                        label: "claude.ai、Claude Desktop、Claude Code の手順（英語）",
                    },
                    { to: "/docs/connecting", label: "Genosを他のツールにつなぐ" },
                ],
            },
            {
                id: "chatgpt",
                name: "ChatGPT",
                status: "planned",
                summary: "予定: GenosをChatGPTのディレクトリに掲載する準備を進めています。",
                links: [{ to: "/developers#mcp", label: "MCPと接続済みアプリ（英語）" }],
            },
            {
                id: "github",
                name: "GitHub",
                status: "live",
                summary:
                    "プルリクエストをタスクにひも付けます。Genos の GitHub App は読み取り専用で、コードにはアクセスしません。インストール時に選んだリポジトリだけが見えます。",
                steps: [
                    "チームのオーナーまたは編集者が、**設定**、**連携** でチームに Genos の GitHub App をインストールします。",
                    "そのあと、各メンバーが認可します。",
                    "タスクの **リンク** 欄にプルリクエストのリンクを貼ると、状態とチェックの結果がタスクに表示されます。",
                ],
                facts: [
                    "担当しているタスクは、ブランチ名にそのタスクIDを含むプルリクエストがマージされると、自動で完了にできます。**設定**、**タスク** で切り替えます。",
                    "接続したAIアプリがプルリクエストを読めるのは、Pro と Max プランです。",
                ],
                links: [{ to: "/docs/tasks", label: "マニュアル: GitHub と Google カレンダー" }],
            },
            {
                id: "google-calendar",
                name: "Google カレンダー",
                status: "live",
                summary:
                    "Googleアカウントをつなぐと、Genosがタスクをカレンダーに追加できます。接続したAIアプリは、カレンダーを読み、頼まれたときに予定を作成・変更できます。",
                steps: [
                    "**設定**、**連携** を開いてGoogleをつなぎます。",
                    "締切のあるタスクをGoogleカレンダーに追加するには、**設定**、**タスク** で **タスクの締切を自動同期する** をオンにします。",
                ],
                facts: [
                    "タスクは終日の予定として入ります。同期は一方向です。Google側で予定を削除しても、タスクは変わりません。",
                ],
                links: [{ to: "/docs/tasks", label: "マニュアル: GitHub と Google カレンダー" }],
            },
            {
                id: "api",
                name: "REST API",
                status: "live",
                summary:
                    "API キーを使って、スクリプトや別のアプリからプロジェクトとタスクを読み取り・作成できます。",
                steps: [
                    "**設定**、**Developer**、**API キー** でキーを作ります。読み取り、または読み取りと書き込みを選びます。",
                    "ヘッダー `Authorization: ApiKey <your key>` で送ります。",
                ],
                facts: [
                    "キーは一度だけ表示されます。有効期限があり、別の期間を選ばなければ90日、最長でも1年です。",
                    "1つのキーで、1分あたり120回までリクエストできます。",
                    "REST API はすべてのプランで使えます。",
                ],
                links: [
                    { to: "/developers#auth", label: "開発者向けAPIリファレンス（英語）" },
                    { to: "/docs/api-keys", label: "API キーと Webhook: 手順" },
                ],
            },
            {
                id: "webhooks",
                name: "Webhook",
                status: "live",
                summary:
                    "何かが起きたときに、Genosがあなたのサーバーに知らせます。チームのオーナーまたは編集者が、**設定**、**Developer**、**Webhook** で、公開されたhttpsアドレスを指定して追加します。",
                facts: [
                    "イベント: `task.created`、`task.updated`、`task.completed`、`task.rejected`、`task.comment_created`、`message.created`。",
                    "配信はすべて署名されているので、Genosから届いたものかをサーバー側で確認できます。",
                    "`message.created` は、選んだチャンネルの分だけ送られます。ダイレクトメッセージは送られません。",
                ],
                links: [
                    { to: "/developers#webhooks", label: "Webhookリファレンス（英語）" },
                    { to: "/docs/api-keys", label: "API キーと Webhook: 手順" },
                ],
            },
            {
                id: "mcp",
                name: "API キーを使うMCP",
                status: "live",
                summary:
                    "サインインできないAIエージェントやスクリプト向けです。GenosをHTTPのMCPサーバーとして追加し、API キーを送ります。",
                steps: [
                    "上と同じように、API キーを作ります。",
                    "次のアドレスを、HTTPのMCPサーバーとして追加します: `{mcpKey}`",
                    "ヘッダー `Authorization: ApiKey <your key>` を送ります。方式は Bearer ではなく ApiKey という語です。",
                ],
                facts: ["MCPには Core プラン以上が必要です。"],
                links: [
                    {
                        to: "/developers#scripts-and-automation",
                        label: "MCPの設定とツール一覧（英語）",
                    },
                ],
            },
        ],
        importHeading: "Slack、Notion、Jira",
        importBody:
            "これらとGenosのあいだに、常時つながる連携はありません。ノートとタスクはファイルから取り込めます。[Genosへの移行](/migrate) を見てください。",
        nextHeading: "次に見るページ",
        nextLinks: [
            { to: "/developers", label: "開発者向け：REST API、MCP ツール、Webhook" },
            { to: "/docs", label: "ドキュメント" },
            { to: "/plans", label: "料金" },
        ],
    },
};
