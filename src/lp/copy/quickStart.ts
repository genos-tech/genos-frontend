import { PLUGIN_MARKETPLACE } from "../../utils/mcpConnect";
import type { ClipName } from "../kit/clips";
import type { Lang } from "../lpLang";

/**
 * /docs/quick-start copy, English and Japanese (MIP-2692): Genos with Claude, from the install to
 * the first piece of work.
 *
 * Truth rules for this file:
 *  - Every step is what the published plugin and the app do (genos-docs `skills/genos/setup/SKILL.md`,
 *    Settings > Developer > Connect your AI). No version number: the plugin changes more often.
 *  - The run shown under "What happens next" is a real one. The words in the pictures are the run's
 *    own; nothing is written for the page.
 *  - ChatGPT has not been tested end to end and the page says so.
 *  - Inline markup, parsed by the page: **bold**, `code`, [label](/path) or [label](#anchor).
 */

export type QuickStartApp = "claudeCode" | "claude" | "chatgpt";

export interface QuickStartStep {
    title: string;
    body: string;
    /** What hangs under the step: a command to copy, the address, the preference line, a picture. */
    show?: Array<
        | { kind: "commands" | "address" | "preference" }
        | { kind: "command"; text: string; label?: string }
        | { kind: "term"; name: string; alt: string }
        | { kind: "shot"; name: string; alt: string }
        | { kind: "panel"; alt: string }
        | { kind: "clip"; name: ClipName }
        | { kind: "flow"; steps: string[]; note: string }
    >;
}

export interface QuickStartCopy {
    title: string;
    lead: string;
    plan: string;
    /** Shown only while the server says the first month is on offer. The billing FAQ's words. */
    freeMonth: string;
    diagram: {
        label: string;
        lanes: [string, string];
        stages: Array<{ name: string; claude: string[]; genos: string[] }>;
        /** A narrow card has room for about 17 Latin letters a line. */
    };
    onThisPage: string;
    connect: {
        heading: string;
        lead: string;
        tabsLabel: string;
        tabs: Record<QuickStartApp, { label: string; steps: QuickStartStep[]; after?: string }>;
    };
    copy: {
        copy: string;
        copied: string;
        failed: string;
        commands: string;
        /** Between the two plugin commands, which are sent one at a time. */
        then: string;
        address: string;
    };
    enlarge: string;
    setup: {
        heading: string;
        lead: string;
        steps: QuickStartStep[];
        rulesSummary: string;
        rulesNote: string;
        changeHeading: string;
        change: string[];
        otherApps: string;
    };
    work: {
        heading: string;
        lead: string;
        steps: QuickStartStep[];
        source: string;
    };
    skills: {
        heading: string;
        lead: string;
        generalHeading: string;
        general: Array<[string, string]>;
        packsHeading: string;
        packsLead: string;
        packs: Array<{ who: string; pack: string; example: string; does: string }>;
    };
    trouble: {
        heading: string;
        items: Array<{ q: string; a: string; shot?: { name: string; alt: string } }>;
    };
    next: { heading: string; links: Array<{ to: string; label: string }> };
}

/** The same sentence as Settings > Developer > Connect your AI (`connectAi.prefText`). */
const PREFERENCE: Record<Lang, string> = {
    en: "When I work, keep Genos up to date: tasks, decisions and progress.",
    ja: "作業するときは、Genos を最新に保ってください。タスク、決定事項、進捗を反映します。",
};
export const QUICK_START_PREFERENCE = PREFERENCE;

/** The skills everyone gets, in the order setup lists them. Names are typed, so never translated. */
export const GENERAL_SKILLS = [
    "/genos:catchup",
    "/genos:wrapup",
    "/genos:weekly-review",
    "/genos:plan-project",
    "/genos:record-decision",
    "/genos:meeting-notes",
    "/genos:triage",
    "/genos:tidy-board",
    "/genos:handoff",
] as const;

export const QUICK_START_COPY: Record<Lang, QuickStartCopy> = {
    en: {
        title: "Quick start: Genos with Claude",
        lead: "Connect Claude to Genos, run one setup command, and work as usual. Claude then keeps the tasks, decisions and progress in Genos.",
        plan: "You need a Genos account on the Core plan or above. Sign-in uses that account: no API key. [Compare plans](/plans)",
        freeMonth:
            "The first 30 days of the Core plan are free, once per account, and no card is needed to start.",
        diagram: {
            label: "Connect, set up, work: what happens in Claude Code and what happens in Genos",
            lanes: ["In Claude Code", "In Genos"],
            stages: [
                {
                    name: "Connect",
                    claude: ["Install the plugin", "Run /mcp"],
                    genos: ["Choose a team", "Press Allow"],
                },
                {
                    name: "Set up",
                    claude: ["Run /genos:setup", "Say yes to the rules"],
                    genos: ["Your work is read", "Nothing is written"],
                },
                {
                    name: "Work",
                    claude: ["Ask as usual:", "“fix this bug”"],
                    genos: ["Task, decision note,", "comment, true status"],
                },
            ],
        },
        onThisPage: "On this page",
        connect: {
            heading: "Connect your app",
            lead: "You do this once.",
            tabsLabel: "Choose your app",
            tabs: {
                claudeCode: {
                    label: "Claude Code",
                    steps: [
                        {
                            title: "Install the plugin",
                            body: "In a terminal, run these two commands in Claude Code. If it asks where to install, choose **Install for you**.",
                            show: [
                                { kind: "commands" },
                                {
                                    kind: "term",
                                    name: "scope",
                                    alt: "Claude Code's plugin screen for genos, with “Install for you (user scope)” selected.",
                                },
                                {
                                    kind: "command",
                                    label: "In VS Code instead: type /plugins, add this under Marketplaces, then under Plugins install genos (from genos) and choose Install for you.",
                                    text: PLUGIN_MARKETPLACE,
                                },
                            ],
                        },
                        {
                            title: "Sign in to Genos",
                            body: "Run `/mcp`, open **plugin:genos:genos** and choose **Authenticate**. Your browser opens Genos.",
                            show: [
                                {
                                    kind: "term",
                                    name: "mcp2",
                                    alt: "The /mcp screen for plugin:genos:genos: status “needs sign-in”, with Authenticate selected.",
                                },
                            ],
                        },
                        {
                            title: "Choose the team and press Allow",
                            body: "Genos shows which app is asking, what it may do and which teams it may use. Deleting, and changing who has access, stay off unless you tick them.",
                            show: [
                                {
                                    kind: "shot",
                                    name: "consent",
                                    alt: "The Genos approval page: Connect Claude Code to Genos, with what it can do, the teams it can use, Deny and Allow.",
                                },
                            ],
                        },
                        {
                            title: "Run setup, then start a new session",
                            body: "Run `/genos:setup` and answer its questions. [What setup does](#setup) is below. When it is done, start a new session. In a terminal: quit with `/exit` and run `claude` again.",
                            show: [{ kind: "command", text: "/genos:setup" }],
                        },
                    ],
                },
                claude: {
                    label: "claude.ai & Desktop",
                    steps: [
                        {
                            title: "Add Genos from the directory",
                            body: "Open [Genos in the Claude directory](https://claude.ai/directory/connectors/genos). It is a Community connector. Press **Connect to Claude** or **Add**, whichever the page shows.",
                        },
                        {
                            title: "Directory limited? Add the address",
                            body: "Skip this if the directory worked. Some organizations limit it. Copy the address, the same one Genos shows under **Settings → Developer → Connect your AI**. In Claude, open **Plugins**, press **Add**, then **Add custom connector**, and paste the address, the whole of it, with nothing after it.",
                            show: [
                                { kind: "address" },
                                { kind: "clip", name: "claude-add-connector" },
                                {
                                    kind: "panel",
                                    alt: "Settings, Developer in Genos: the Connect your AI panel with one tab per app and its steps.",
                                },
                                {
                                    kind: "flow",
                                    steps: [
                                        "Plugins",
                                        "Add",
                                        "Add custom connector",
                                        "Paste the address",
                                    ],
                                    note: "A drawing, not a screenshot. Some accounts show Customize, then Connectors.",
                                },
                            ],
                        },
                        {
                            title: "Sign in and press Allow",
                            body: "Claude opens Genos. Choose the team and what Claude may do, then press **Allow**. That is all: the connector already gives Claude the core rules.",
                        },
                        {
                            title: "Optional: one line in your preferences",
                            body: "Paste this under **Settings → Profile** in Claude, so it keeps Genos up to date in every chat.",
                            show: [{ kind: "preference" }],
                        },
                    ],
                    after: "`/genos:setup` writes a rules file only in Claude Code. The skills are optional here: open [the Genos plugin in Claude's directory](https://claude.ai/customize/plugins/id/b148d850-07a6-453e-9d75-ac961d86c1fa%40anthropic-plugin-directory?via=directory) and press **Add** or **Install**, whichever the page shows. If you cannot find it, or your organization limits the directory, upload the plugin zip instead: open Plugins (or Customize, then Plugins), press Add, then Upload plugin. The zip is linked in the Connect your AI panel.",
                },
                chatgpt: {
                    label: "ChatGPT",
                    steps: [
                        {
                            title: "Add Genos",
                            body: "Genos is being listed in ChatGPT's directory. Until then, on a ChatGPT plan that allows custom MCP servers, add one with this address and choose sign-in with OAuth.",
                            show: [{ kind: "address" }],
                        },
                        {
                            title: "Sign in and press Allow",
                            body: "Choose the team and what ChatGPT may do, then press **Allow**.",
                        },
                        {
                            title: "Optional: one line in your custom instructions",
                            body: "Paste this under **Settings → Personalization**.",
                            show: [{ kind: "preference" }],
                        },
                    ],
                    after: "This path has not been tested end to end with ChatGPT yet. There are no Genos skills in ChatGPT.",
                },
            },
        },
        copy: {
            copy: "Copy",
            copied: "Copied",
            failed: "Could not copy. Select the text instead.",
            commands: "The two plugin commands",
            then: "Press Enter, then paste the second command:",
            address: "The address to paste",
        },
        enlarge: "Open the picture in full size",
        setup: {
            heading: "What /genos:setup does",
            lead: "It runs in Claude Code, shows you every line before it writes one, and writes nothing to Genos. The pictures are from one real setup, shortened where you see “…”.",
            steps: [
                {
                    title: "It checks the connection and your plan",
                    body: "It reads your briefing from Genos. Then it asks what kind of work you do, which decides the extra rules and the skill pack it suggests.",
                    show: [
                        {
                            kind: "term",
                            name: "setup-start",
                            alt: "Setup says Genos is connected and asks what kind of work this is for you. The answer typed is “software”.",
                        },
                    ],
                },
                {
                    title: "You choose where the rules go",
                    body: "The recommended file, `~/.claude/rules/genos.md`, is on your computer and works in every project you open.",
                    show: [
                        {
                            kind: "term",
                            name: "setup-where",
                            alt: "Setup asks where the Genos rules should go. Option A, ~/.claude/rules/genos.md, is recommended.",
                        },
                    ],
                },
                {
                    title: "It shows the rules and writes them after your yes",
                    body: "It prints the whole text and asks before it writes. Claude Code also asks for permission to write the file. At the end it suggests one skill pack and tells you to start a new session.",
                    show: [
                        {
                            kind: "term",
                            name: "setup-write",
                            alt: "Setup asks whether to write the rules to ~/.claude/rules/genos.md. After “yes” it confirms, suggests the genos-engineering pack and says the rules apply from the next session.",
                        },
                    ],
                },
            ],
            rulesSummary: "Read the rules text",
            rulesNote:
                "This is the file one setup wrote for software work. Yours can differ: setup adds the part for your kind of work, and a newer plugin can word a line differently. You always see the exact text first.",
            changeHeading: "How to change it",
            change: [
                "Run `/genos:setup` again. It shows only what changes and replaces only its own block.",
                "Edit the file yourself. It is plain text.",
                "To stop using the rules, delete the block between the two markers.",
            ],
            otherApps:
                "Claude asks to read a file outside your folder during setup: it is your own rules file or the setup skill's own template. Allowing those reads is enough.",
        },
        work: {
            heading: "What happens next",
            lead: "A real first request in a new project, in Claude Code, after setup. Nobody mentioned Genos in it.",
            steps: [
                {
                    title: "You report a bug, in your own words",
                    body: "Claude searches Genos for an existing task first. There is none, so it files one and starts.",
                    show: [
                        {
                            kind: "term",
                            name: "work-ask",
                            alt: "A bug report typed into Claude Code. Claude finds no matching task in Genos, files one, confirms the cause, and finds a second bug it files instead of fixing.",
                        },
                    ],
                },
                {
                    title: "The task is in Genos",
                    body: "With your words, the steps to reproduce and what counts as done.",
                    show: [
                        {
                            kind: "shot",
                            name: "task",
                            alt: "The task in Genos: the request in the person's words, steps to reproduce, expected, actual and acceptance criteria.",
                        },
                    ],
                },
                {
                    title: "The choices it made are in a decision note",
                    body: "Each with the reason and what else was considered. It says that you have not seen them yet.",
                    show: [
                        {
                            kind: "shot",
                            name: "note",
                            alt: "A note titled “Decision: where lists sit after they redraw”, listing each choice with why and what was considered.",
                        },
                    ],
                },
                {
                    title: "It reports on the task and sets a true status",
                    body: "What was done, how it was checked and what was not checked. The status is Pending, because it waits for you, with the reason. Changes made through a connected app are marked.",
                    show: [
                        {
                            kind: "shot",
                            name: "comment",
                            alt: "The task's comments: Ready for your look and merge, what was checked and not checked, and the status change from WIP to Pending. Both are marked via MCP.",
                        },
                    ],
                },
                {
                    title: "You get the short version in Claude Code",
                    body: "With the links, the choices to check, and your next step.",
                    show: [
                        {
                            kind: "term",
                            name: "work-done",
                            alt: "Claude's answer: the bug is fixed but not merged, the choices to check, and that POC-1 is Pending until you decide.",
                        },
                    ],
                },
                {
                    title: "The second bug is on the board, not lost",
                    body: "Claude found it while testing. It was outside your request, so it was filed and left for you to decide.",
                    show: [
                        {
                            kind: "shot",
                            name: "board",
                            alt: "The project's task table in Genos: the fixed bug is Pending and the second bug is Open.",
                        },
                    ],
                },
            ],
            source: "The Claude Code pictures are shortened. The Genos pictures show what that run wrote, in a sample workspace.",
        },
        skills: {
            heading: "Skills: work you call by name",
            lead: "A skill is a ready-made way to do one job. Type its name, or ask for the job in your own words. Each one reads first. Most ask before they write, and always before a change that touches other people.",
            generalHeading: "In the plugin, for everyone",
            general: [
                ["/genos:catchup", "Today on one screen, and up to three next steps"],
                [
                    "/genos:wrapup",
                    "End of the day: what you did, and statuses that are still true",
                ],
                ["/genos:weekly-review", "What got done, what slipped, and next week's top five"],
                ["/genos:plan-project", "A goal becomes a milestone with tasks, in order"],
                [
                    "/genos:record-decision",
                    "A decision note with the reason, linked from its task",
                ],
                ["/genos:meeting-notes", "Minutes, one task per action, and the decisions"],
                ["/genos:triage", "Each thing that waits on you gets an outcome"],
                ["/genos:tidy-board", "Old or untrue statuses and loose tasks, fixed in one go"],
                ["/genos:handoff", "Everything someone needs to carry on with your work"],
            ],
            packsHeading: "Role packs, optional",
            packsLead:
                "Setup suggests the one that fits your work. In a terminal, install it with `/plugin install <pack>@genos`. In VS Code, install it from `/plugins`.",
            packs: [
                {
                    who: "Software",
                    pack: "genos-engineering",
                    example: "/genos-engineering:ready-to-merge",
                    does: "Every pull request of a task: order, checks, merge now yes or no",
                },
                {
                    who: "Product",
                    pack: "genos-product",
                    example: "/genos-product:write-spec",
                    does: "Goal, why, acceptance criteria and open questions",
                },
                {
                    who: "Design",
                    pack: "genos-designer",
                    example: "/genos-designer:design-handoff",
                    does: "A handoff note, linked from every build task",
                },
                {
                    who: "Sales",
                    pack: "genos-sales",
                    example: "/genos-sales:call-follow-up",
                    does: "A call note, and the follow-ups as tasks",
                },
                {
                    who: "Marketing",
                    pack: "genos-marketing",
                    example: "/genos-marketing:campaign-plan",
                    does: "A campaign milestone with dates counted back from the launch",
                },
                {
                    who: "Customer support",
                    pack: "genos-support",
                    example: "/genos-support:ticket-to-task",
                    does: "A customer report becomes a task, after a duplicate search",
                },
                {
                    who: "Research",
                    pack: "genos-research",
                    example: "/genos-research:experiment-log",
                    does: "A findings note: question, method, numbers, conclusion",
                },
                {
                    who: "Teaching",
                    pack: "genos-teaching",
                    example: "/genos-teaching:course-plan",
                    does: "A milestone per unit, with a dated task per lesson",
                },
                {
                    who: "Studying",
                    pack: "genos-student",
                    example: "/genos-student:exam-prep",
                    does: "A revision plan by topic, with dated sessions",
                },
                {
                    who: "Founders and small teams",
                    pack: "genos-founder",
                    example: "/genos-founder:weekly-priorities",
                    does: "Five priorities for the week, with the reason for each",
                },
            ],
        },
        trouble: {
            heading: "If something does not work",
            items: [
                {
                    q: "There is no browser on this computer (SSH, a server)",
                    a: "`/mcp` shows a sign-in address. Open it on another computer, press Allow, then paste the full address your browser ends on back into Claude Code, within a minute.",
                },
                {
                    q: "Genos asks for my password again",
                    a: "Genos asks once more before it connects an app. You are not asked again for 10 minutes. Accounts that sign in with Google or GitHub have no password and are not asked.",
                    shot: {
                        name: "confirm",
                        alt: "Genos asks for the password before it adds an AI app: Confirm it's you.",
                    },
                },
                {
                    q: "Claude says the Genos tools are not loaded",
                    a: "Claude Code can list the Genos tools by name only and load them when needed. Ask it to load the Genos tools. If it still finds none, run `/mcp` and check that **plugin:genos:genos** is connected, then start a new session.",
                },
                {
                    q: "Claude signed in, but Genos refuses its requests",
                    a: "The address is not complete. Paste all of it, including `/api/public/v1/mcp/core`, with no slash and nothing after it.",
                },
                {
                    q: "The plan is not high enough",
                    a: "The connection needs the Core plan or above. On Free, the approval page says so. An app you connected earlier shows as Paused and works again once you are on Core. [Compare plans](/plans)",
                },
                {
                    q: "I want to connect with an API key instead of signing in",
                    a: "A key is for scripts and agents that cannot sign in. Make one in **Settings → Developer → API keys**. Then run the `claude mcp add` command from the guide, with the header `Authorization: ApiKey <your key>`. [API keys, step by step](/docs/api-keys)",
                },
                {
                    q: "I connected with an API key and see only three Genos commands",
                    a: "That is expected. A key connection brings the Genos tools and the three commands Genos itself offers: `catch_me_up`, `plan_my_day` and `make_html_note`. The `/genos:` skills come with the plugin, which signs in with your account instead of a key. To get them, remove the key connection with `claude mcp remove genos`, then follow the Claude Code steps above. That way Genos is not connected twice.",
                },
                {
                    q: "I want to disconnect",
                    a: "In Genos, open **Settings → Developer → Connected apps** and press **Revoke**. The app stops working on its next request. To remove the plugin: `/plugin uninstall genos@genos` in a terminal, or `/plugins` in VS Code.",
                },
            ],
        },
        next: {
            heading: "More",
            links: [
                { to: "/docs/connecting", label: "Connecting Genos to other tools, in full" },
                { to: "/developers", label: "Developers: REST API, MCP tools and webhooks" },
                { to: "/support", label: "Support" },
            ],
        },
    },
    ja: {
        title: "クイックスタート：Claude で Genos を使う",
        lead: "Claude を Genos に接続し、セットアップを1回実行したら、あとはいつもどおり作業するだけです。タスク、決定、進捗は Claude が Genos に残します。",
        plan: "Core プラン以上の Genos アカウントが必要です。サインインにはそのアカウントを使うので、API キーは要りません。[プランを比べる](/plans)",
        freeMonth:
            "Core プランの最初の 30 日間を、アカウントごとに一度無料でお使いいただけます。始めるのにカードは不要です。",
        diagram: {
            label: "接続、セットアップ、作業。Claude Code で起きることと Genos で起きること",
            lanes: ["Claude Code で", "Genos で"],
            stages: [
                {
                    name: "接続",
                    claude: ["プラグインを入れる", "/mcp を実行"],
                    genos: ["チームを選ぶ", "「許可」を押す"],
                },
                {
                    name: "セットアップ",
                    claude: ["/genos:setup を実行", "ルールに「yes」"],
                    genos: ["仕事を読むだけ", "何も書き込まない"],
                },
                {
                    name: "作業",
                    claude: ["いつもどおり頼む", "「このバグを直して」"],
                    genos: ["タスク、決定ノート", "コメント、状態"],
                },
            ],
        },
        onThisPage: "このページの内容",
        connect: {
            heading: "アプリを接続する",
            lead: "接続は一度だけです。",
            tabsLabel: "使うアプリを選ぶ",
            tabs: {
                claudeCode: {
                    label: "Claude Code",
                    steps: [
                        {
                            title: "プラグインを入れる",
                            body: "ターミナルの Claude Code で、次の2つのコマンドを実行します。インストール先を聞かれたら **Install for you** を選びます。",
                            show: [
                                { kind: "commands" },
                                {
                                    kind: "term",
                                    name: "scope",
                                    alt: "Claude Code のプラグイン画面。genos の「Install for you (user scope)」が選ばれている。",
                                },
                                {
                                    kind: "command",
                                    label: "VS Code では代わりに、/plugins と入力し、Marketplaces でこれを追加してから、Plugins で genos（from genos）をインストールして Install for you を選びます。",
                                    text: PLUGIN_MARKETPLACE,
                                },
                            ],
                        },
                        {
                            title: "Genos にサインインする",
                            body: "`/mcp` を実行し、**plugin:genos:genos** を開いて **Authenticate** を選びます。ブラウザーで Genos が開きます。",
                            show: [
                                {
                                    kind: "term",
                                    name: "mcp2",
                                    alt: "/mcp の plugin:genos:genos の画面。状態は「needs sign-in」で、Authenticate が選ばれている。",
                                },
                            ],
                        },
                        {
                            title: "チームを選んで「許可」を押す",
                            body: "どのアプリが求めているか、何ができるか、どのチームを使えるかが表示されます。削除と、アクセスできる人の変更は、チェックを入れない限りオフのままです。",
                            show: [
                                {
                                    kind: "shot",
                                    name: "consent",
                                    alt: "Genos の承認ページ。Claude Code を Genos に接続し、できることと使えるチームを選んで、拒否または許可を押す。",
                                },
                            ],
                        },
                        {
                            title: "セットアップを実行し、新しいセッションを始める",
                            body: "`/genos:setup` を実行して質問に答えます。内容は下の [/genos:setup がすること](#setup) をご覧ください。終わったら新しいセッションを始めます。ターミナルでは `/exit` で終了し、もう一度 `claude` を実行します。",
                            show: [{ kind: "command", text: "/genos:setup" }],
                        },
                    ],
                },
                claude: {
                    label: "claude.ai と Desktop",
                    steps: [
                        {
                            title: "ディレクトリから Genos を追加する",
                            body: "[Claude のディレクトリにある Genos](https://claude.ai/directory/connectors/genos) を開きます。Community コネクタです。ページに表示される **Connect to Claude** または **Add** を押します。",
                        },
                        {
                            title: "ディレクトリが使えないときは、アドレスで追加",
                            body: "ディレクトリで追加できた場合は、この手順は不要です。組織によっては、ディレクトリが制限されています。Genos の **設定 → Developer → AI を接続する** に表示されるアドレスをコピーします。Claude で **Plugins** を開き、**Add**、**Add custom connector** の順に押し、アドレスを全部、後ろに何も付けずに貼り付けます。",
                            show: [
                                { kind: "address" },
                                { kind: "clip", name: "claude-add-connector" },
                                {
                                    kind: "panel",
                                    alt: "Genos の設定の Developer。アプリごとのタブと手順がある「AI を接続する」パネル。",
                                },
                                {
                                    kind: "flow",
                                    steps: [
                                        "Plugins",
                                        "Add",
                                        "Add custom connector",
                                        "アドレスを貼り付け",
                                    ],
                                    note: "画面の写真ではなく、手順の図です。アカウントによっては Customize の Connectors です。",
                                },
                            ],
                        },
                        {
                            title: "サインインして「許可」を押す",
                            body: "Claude から Genos が開きます。チームと Claude に許可する内容を選び、**許可** を押します。これで終わりです。基本のルールはコネクタが Claude に伝えます。",
                        },
                        {
                            title: "任意：個人設定に1行を追加する",
                            body: "Claude の **Settings → Profile** に貼り付けると、どのチャットでも Genos が最新に保たれます。",
                            show: [{ kind: "preference" }],
                        },
                    ],
                    after: "`/genos:setup` がルールのファイルを書くのは Claude Code だけです。ここではスキルは任意です。使う場合は、[Claude のディレクトリにある Genos プラグイン](https://claude.ai/customize/plugins/id/b148d850-07a6-453e-9d75-ac961d86c1fa%40anthropic-plugin-directory?via=directory) を開き、ページに表示される **Add** または **Install** を押します。見つからない場合や、組織がディレクトリを制限している場合は、代わりにプラグインの zip をアップロードします。Plugins（または Customize の Plugins）を開き、Add、Upload plugin の順に押します。zip へのリンクは「AI を接続する」パネルにあります。",
                },
                chatgpt: {
                    label: "ChatGPT",
                    steps: [
                        {
                            title: "Genos を追加する",
                            body: "Genos は ChatGPT のディレクトリへの掲載を準備中です。それまでは、カスタム MCP サーバーを使える ChatGPT のプランで、次のアドレスを使い、OAuth でのサインインを選んで追加します。",
                            show: [{ kind: "address" }],
                        },
                        {
                            title: "サインインして「許可」を押す",
                            body: "チームと ChatGPT に許可する内容を選び、**許可** を押します。",
                        },
                        {
                            title: "任意：カスタム指示に1行を追加する",
                            body: "**設定 → パーソナライズ** に貼り付けます。",
                            show: [{ kind: "preference" }],
                        },
                    ],
                    after: "ChatGPT との接続は、まだ最後まで動作確認できていません。ChatGPT では Genos のスキルは使えません。",
                },
            },
        },
        copy: {
            copy: "コピー",
            copied: "コピーしました",
            failed: "コピーできませんでした。文字を選択してコピーしてください。",
            commands: "プラグインの2つのコマンド",
            then: "Enterを押してから、2つ目のコマンドを貼り付けます。",
            address: "貼り付けるアドレス",
        },
        enlarge: "画像を原寸で開く",
        setup: {
            heading: "/genos:setup がすること",
            lead: "Claude Code で動きます。書き込む前に必ず全文を見せ、Genos には何も書き込みません。画像は実際のセットアップのもので、「…」の部分は省いています。画面は英語です。",
            steps: [
                {
                    title: "接続とプランを確認する",
                    body: "Genos からあなたの状況を読みます。次に、どんな仕事のためかを聞きます。答えによって、追加するルールと、すすめるスキルパックが決まります。",
                    show: [
                        {
                            kind: "term",
                            name: "setup-start",
                            alt: "Genos に接続済みと伝え、どんな仕事のためかを聞くセットアップの画面。答えは「software」。",
                        },
                    ],
                },
                {
                    title: "ルールの置き場所を選ぶ",
                    body: "おすすめの `~/.claude/rules/genos.md` は自分のコンピューターにあり、開いたすべてのプロジェクトで使われます。",
                    show: [
                        {
                            kind: "term",
                            name: "setup-where",
                            alt: "ルールをどこに置くかを聞く画面。A の ~/.claude/rules/genos.md がおすすめ。",
                        },
                    ],
                },
                {
                    title: "ルールを見せ、「yes」のあとに書き込む",
                    body: "全文を表示し、書き込む前に確認します。Claude Code もファイルへの書き込みの許可を求めます。最後にスキルパックを1つすすめ、新しいセッションを始めるよう案内します。",
                    show: [
                        {
                            kind: "term",
                            name: "setup-write",
                            alt: "~/.claude/rules/genos.md に書き込むかを聞き、「yes」のあとに書き込みを確認し、genos-engineering をすすめ、次のセッションから有効と伝える画面。",
                        },
                    ],
                },
            ],
            rulesSummary: "ルールの全文を読む（英語）",
            rulesNote:
                "ソフトウェアの仕事向けに、実際のセットアップが書いたファイルです。仕事の種類に合わせた部分が変わるほか、新しいプラグインでは文言が変わることがあります。書き込む前に、必ずその全文が表示されます。",
            changeHeading: "変更するには",
            change: [
                "もう一度 `/genos:setup` を実行します。変わる部分だけを表示し、自分のブロックだけを置き換えます。",
                "ファイルを自分で編集します。ふつうのテキストです。",
                "使うのをやめるときは、2つの印の間のブロックを削除します。",
            ],
            otherApps:
                "セットアップ中に、フォルダの外のファイルを読む許可を Claude が求めます。自分のルールのファイルか、セットアップのひな形です。その読み取りだけを許可すれば十分です。",
        },
        work: {
            heading: "そのあとに起きること",
            lead: "セットアップ後の Claude Code で、新しいプロジェクトの最初に頼んだ実際の例です。依頼の文に Genos という言葉は出てきません。画面は英語です。",
            steps: [
                {
                    title: "自分の言葉でバグを伝える",
                    body: "Claude はまず、同じタスクが Genos にないか探します。なかったので、タスクを作って始めます。",
                    show: [
                        {
                            kind: "term",
                            name: "work-ask",
                            alt: "Claude Code に書かれたバグの報告。Claude は Genos に同じタスクがないことを確かめ、タスクを作り、原因を確認し、別のバグは直さずに登録する。",
                        },
                    ],
                },
                {
                    title: "タスクが Genos にできる",
                    body: "あなたの言葉、再現の手順、何をもって完了とするかが書かれます。",
                    show: [
                        {
                            kind: "shot",
                            name: "task",
                            alt: "Genos のタスク。依頼した人の言葉、再現手順、期待する動作、実際の動作、受け入れ条件。",
                        },
                    ],
                },
                {
                    title: "決めたことは決定ノートに残る",
                    body: "それぞれに理由と、ほかに検討したことが書かれます。あなたがまだ見ていないことも書かれます。",
                    show: [
                        {
                            kind: "shot",
                            name: "note",
                            alt: "「Decision: where lists sit after they redraw」というノート。決めたことごとに理由と検討した案がある。",
                        },
                    ],
                },
                {
                    title: "タスクに報告し、状態を正しくする",
                    body: "したこと、確かめ方、確かめていないこと。あなたの確認待ちなので、状態は理由つきで Pending になります。接続したアプリによる変更には印が付きます。",
                    show: [
                        {
                            kind: "shot",
                            name: "comment",
                            alt: "タスクのコメント。確認とマージ待ちであること、確かめたことと確かめていないこと、状態が WIP から Pending に変わったこと。どちらにも MCP 経由の印がある。",
                        },
                    ],
                },
                {
                    title: "Claude Code には短い報告が届く",
                    body: "リンク、確認してほしいこと、次にすることが書かれます。",
                    show: [
                        {
                            kind: "term",
                            name: "work-done",
                            alt: "Claude の返事。バグは直ったがマージしていないこと、確認してほしいこと、POC-1 は決まるまで Pending であること。",
                        },
                    ],
                },
                {
                    title: "もう1つのバグも、ボードに残る",
                    body: "Claude がテスト中に見つけました。頼まれた範囲の外なので、登録だけして判断を任せています。",
                    show: [
                        {
                            kind: "shot",
                            name: "board",
                            alt: "Genos のタスクの表。直したバグは Pending、もう1つのバグは Open。",
                        },
                    ],
                },
            ],
            source: "Claude Code の画像は短くしています。Genos の画像は、その作業で書かれた内容をサンプルのワークスペースで表示したものです。",
        },
        skills: {
            heading: "スキル：名前で呼び出す仕事",
            lead: "スキルは、1つの仕事のための決まったやり方です。名前を入力するか、自分の言葉で頼みます。どれもまず読み、多くは書き込む前に確認します。ほかの人に関わる変更の前には、必ず確認します。",
            generalHeading: "プラグインに入っているもの（全員向け）",
            general: [
                ["/genos:catchup", "今日のことを1画面に。次にすることを3つまで"],
                ["/genos:wrapup", "1日の終わりに、したことと、状態が正しいかの確認"],
                ["/genos:weekly-review", "終わったこと、遅れたこと、来週の上位5つ"],
                ["/genos:plan-project", "目標を、順番のあるタスクとマイルストーンに"],
                ["/genos:record-decision", "理由つきの決定ノート。タスクからリンク"],
                ["/genos:meeting-notes", "議事録、やることごとのタスク、決まったこと"],
                ["/genos:triage", "あなたを待っているもの1つずつに結論を"],
                ["/genos:tidy-board", "古い状態や正しくない状態、親のないタスクをまとめて整理"],
                ["/genos:handoff", "仕事を引き継ぐ人に必要なことをまとめて"],
            ],
            packsHeading: "職種別のパック（任意）",
            packsLead:
                "仕事に合うものをセットアップがすすめます。ターミナルでは `/plugin install <pack>@genos` を実行して入れます。VS Code では `/plugins` から入れます。",
            packs: [
                {
                    who: "ソフトウェア",
                    pack: "genos-engineering",
                    example: "/genos-engineering:ready-to-merge",
                    does: "タスクのプルリクエストごとに、順番、チェック、今マージしてよいか",
                },
                {
                    who: "プロダクト",
                    pack: "genos-product",
                    example: "/genos-product:write-spec",
                    does: "目標、理由、受け入れ条件、未解決の質問",
                },
                {
                    who: "デザイン",
                    pack: "genos-designer",
                    example: "/genos-designer:design-handoff",
                    does: "引き渡しのノート。実装のタスクすべてからリンク",
                },
                {
                    who: "営業",
                    pack: "genos-sales",
                    example: "/genos-sales:call-follow-up",
                    does: "商談のノートと、次にすることのタスク",
                },
                {
                    who: "マーケティング",
                    pack: "genos-marketing",
                    example: "/genos-marketing:campaign-plan",
                    does: "公開日から逆算した日付つきのマイルストーン",
                },
                {
                    who: "カスタマーサポート",
                    pack: "genos-support",
                    example: "/genos-support:ticket-to-task",
                    does: "お客様の報告を、重複を確かめてタスクに",
                },
                {
                    who: "研究",
                    pack: "genos-research",
                    example: "/genos-research:experiment-log",
                    does: "問い、方法、数値、結論をまとめた記録",
                },
                {
                    who: "教育",
                    pack: "genos-teaching",
                    example: "/genos-teaching:course-plan",
                    does: "単元ごとのマイルストーンと、日付つきの授業タスク",
                },
                {
                    who: "学習",
                    pack: "genos-student",
                    example: "/genos-student:exam-prep",
                    does: "テーマごとの復習計画と、日付つきの学習時間",
                },
                {
                    who: "創業者・少人数のチーム",
                    pack: "genos-founder",
                    example: "/genos-founder:weekly-priorities",
                    does: "その週の優先事項5つと、それぞれの理由",
                },
            ],
        },
        trouble: {
            heading: "うまくいかないとき",
            items: [
                {
                    q: "このコンピューターにブラウザーがない（SSH、サーバー）",
                    a: "`/mcp` にサインイン用のアドレスが表示されます。別のコンピューターで開いて「許可」を押し、ブラウザーが最後に開いたアドレスの全体を、1分以内に Claude Code へ貼り付けます。",
                },
                {
                    q: "Genos がもう一度パスワードを求める",
                    a: "アプリを接続する前に、Genos はもう一度確認します。その後10分間は求められません。Google や GitHub でサインインするアカウントにはパスワードがないので、求められません。",
                    shot: {
                        name: "confirm",
                        alt: "AI アプリを追加する前に、Genos がパスワードを求める「ご本人確認」の画面。",
                    },
                },
                {
                    q: "Genos のツールが読み込まれていない、と Claude が言う",
                    a: "Claude Code は、Genos のツールを名前だけ一覧にして、必要なときに読み込むことがあります。Genos のツールを読み込むよう頼んでください。それでも見つからないときは、`/mcp` で **plugin:genos:genos** が接続されているか確かめ、新しいセッションを始めます。",
                },
                {
                    q: "サインインできたのに、Genos に拒否される",
                    a: "アドレスが途中で切れています。`/api/public/v1/mcp/core` まで全部、最後にスラッシュなどを付けずに貼り付けてください。",
                },
                {
                    q: "プランが足りない",
                    a: "接続には Core プラン以上が必要です。無料プランでは、承認ページにそう表示されます。以前に接続したアプリは「一時停止中」と表示され、Core 以上にすると再び動きます。[プランを比べる](/plans)",
                },
                {
                    q: "サインインではなく API キーで接続したい",
                    a: "API キーは、サインインできないスクリプトやエージェント向けです。**設定 → Developer → APIキー** でキーを作ります。次に、ガイドにある `claude mcp add` のコマンドを、ヘッダー `Authorization: ApiKey <あなたのキー>` を付けて実行します。[API キーの手順](/docs/api-keys)",
                },
                {
                    q: "API キーで接続したら、Genos のコマンドが3つしか表示されない",
                    a: "それで正常です。キーで接続すると、Genos のツールと、Genos 自身が用意する3つのコマンド `catch_me_up`、`plan_my_day`、`make_html_note` が使えます。`/genos:` のスキルはプラグインに含まれていて、プラグインはキーではなくあなたのアカウントでサインインします。スキルを使うには、`claude mcp remove genos` でキーの接続を外してから、上の Claude Code の手順に従います。こうすると Genos が二重に接続されません。",
                },
                {
                    q: "接続をやめたい",
                    a: "Genos の **設定 → Developer → 接続済みアプリ** で **取り消す** を押します。アプリは次のリクエストから動かなくなります。プラグインを外すには、ターミナルでは `/plugin uninstall genos@genos` を実行し、VS Code では `/plugins` を使います。",
                },
            ],
        },
        next: {
            heading: "関連ページ",
            links: [
                { to: "/docs/connecting", label: "Genos をほかのツールにつなぐ（詳しい説明）" },
                { to: "/developers", label: "開発者向け：REST API、MCP ツール、Webhook" },
                { to: "/support", label: "サポート" },
            ],
        },
    },
};
