#!/usr/bin/env node
/**
 * Retake the product screenshots the marketing pages use (MIP-1232).
 *
 *   node scripts/lp-screenshots.mjs [--base http://localhost:3000] [--lang ja,en] [--only tasks,note] [--out DIR]
 *
 * It signs into a FRESH demo workspace through the app's own "Try the demo" button
 * (the api seeds an isolated, throwaway team: see genos-api `demo_seeder` /
 * `demo_v2`), stages each scene, and writes `public/lp/shots/<lang>/<name>.webp`
 * (1x) and `<name>@2x.webp`. Real or test accounts are never used, so no real
 * names, emails or messages can end up on the public site.
 *
 * The `agent-work` scenes write a few tasks and one question through the api's own MCP endpoint, so
 * the api needs `AGENT_QUESTIONS=true` and `MCP_OAUTH_ENABLED=true`. The app rightly asks for a
 * password before it connects an AI app and a demo visitor has none, so the connection (what a
 * sign-in from Claude Code would leave) is made in the local api's Django shell; say how to reach
 * yours with `--api-shell` if it is not the dev compose stack's `genos-api` container.
 *
 * Needs a running stack whose api seeds the demo (local only: it POSTs a demo
 * sign-in, which writes rows; never aim it at production), ideally on a database with no
 * leftover demo teams (the team's name gets a number once the pool of six is used up), plus:
 *   npm i --no-save playwright-core      (not a project dependency)
 *   CHROME_PATH=/path/to/chrome-or-chromium  (or a Playwright browser cache)
 *   cwebp on PATH                         (brew install webp)
 * The Spotlight scenes (`ask`, `approval`) make one live AI call each on the
 * local api (a few cents); `--only` skips them.
 *
 * What each picture shows (and its size) is `src/lp/kit/shots.json`, shared with the pages.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
};
const BASE = opt("base", "http://localhost:3000");
const LANGS = opt("lang", "ja,en").split(",");
// The command that runs Python in the local api; the code is added as its last argument.
const API_SHELL = opt("api-shell", "docker exec genos-api python manage.py shell -c").split(" ");
const ONLY = opt("only", "") ? new Set(opt("only", "").split(",")) : null;
// `--out <dir>` writes somewhere else, so a try-out never overwrites the pictures on the site.
const OUT = opt("out", new URL("../public/lp/shots/", import.meta.url).pathname);

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const NARROW_DESKTOP = { width: 960, height: 720 };

const findChrome = () => {
    if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
    const cache = join(homedir(), "Library/Caches/ms-playwright");
    if (existsSync(cache)) {
        for (const dir of readdirSync(cache).filter((d) => d.startsWith("chromium-"))) {
            const p = join(
                cache,
                dir,
                "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
            );
            if (existsSync(p)) return p;
        }
    }
    throw new Error("Set CHROME_PATH to a Chrome/Chromium binary.");
};

const { chromium } = await import("playwright-core").catch(() => {
    throw new Error("Run `npm i --no-save playwright-core` first.");
});

/** UI strings the scenes click, per language (the app's own labels). */
const UI = {
    en: {
        demo: /demo/i,
        chat: "Chats",
        tasks: "Tasks",
        notes: "Notes",
        inbox: "Inbox",
        todo: "To-Do",
        board: "Board",
        table: "Table",
        project: "Website Redesign",
        note: /Design system inventory/,
        general: /^general/,
        task: /Investigate slow homepage load/,
        ask: "What's blocking the homepage rebuild?",
        write: "Add a to-do for tomorrow: review the hero illustration variants with Carol",
        report: "What to do today",
        showTasks: "Show tasks",
        priorities: "This week's priorities",
        // The "Launch plan" project the v2 demo seeds with agent-written rows (genos-api MIP-1740).
        launch: "Launch plan",
        recordTask: "Book the demo room",
        milestone: "March launch",
        activityTab: "Activity",
        // What the "Agent work" scene has the person's AI app write, so its tab has something to show.
        work: {
            ask: {
                title: "Pick the day to announce",
                text: "Announce on Tuesday or Thursday?",
                options: ["Tuesday", "Thursday"],
                recommendation: "Thursday: Tuesday is the day of the conference.",
            },
            active: [
                ["Write the announcement", "First draft is ready. Checking the dates now."],
                ["Build the sign-up page", "The form works. Next: the confirmation email."],
            ],
            finished: ["Answer the common questions", "Twelve answers written and checked."],
        },
    },
    ja: {
        demo: /デモ/,
        chat: "チャット",
        tasks: "タスク",
        notes: "ノート",
        inbox: "受信箱",
        todo: "To-Do",
        board: "ボード",
        table: "テーブル",
        project: "Web サイトリニューアル",
        note: /Design system|design system|デザインシステム/,
        general: /^全体/,
        task: /ホームページ読み込み遅延/,
        ask: "ホームページの作り直しを止めているものは何ですか？",
        write: "明日のTo-Doに追加：Carolとヒーロー画像のバリエーションをレビューする",
        report: "今日やること",
        showTasks: "タスクの表示",
        priorities: "今週の優先事項",
        launch: "ローンチ計画",
        recordTask: "デモ用の会議室を予約する",
        milestone: "3月のローンチ",
        activityTab: "アクティビティ",
        work: {
            ask: {
                title: "告知する曜日を決める",
                text: "告知は火曜日と木曜日のどちらにしますか？",
                options: ["火曜日", "木曜日"],
                recommendation: "木曜日です。火曜日はカンファレンスと重なります。",
            },
            active: [
                ["告知文を書く", "下書きができました。日付を確認しています。"],
                ["申し込みページを作る", "フォームは動きます。次は確認メールです。"],
            ],
            finished: ["よくある質問に答える", "回答を12件書いて確認しました。"],
        },
    },
};

const HIDE = `
  #genos-banner-region, [data-testid="permission-banner"], #genos-toast-region { display: none !important; }
  :root { --app-banner-h: 0px !important; }
`;

const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const API = opt("api", "http://localhost:8890/api/v2");

async function signInToDemo(browser, lang, viewport, dark = false) {
    const ctx = await browser.newContext({
        viewport,
        deviceScaleFactor: 2,
        locale: lang === "ja" ? "ja-JP" : "en-US",
        timezoneId: "Asia/Tokyo",
        colorScheme: dark ? "dark" : "light",
    });
    const page = await ctx.newPage();
    let session = null;
    page.on("response", async (res) => {
        if (res.url().endsWith("/user/demo/") && res.ok())
            session = await res.json().catch(() => null);
    });
    await page.goto(`${BASE}/signin?lang=${lang}`, { waitUntil: "load" });
    await page.getByRole("button", { name: UI[lang].demo }).first().click();
    await page.waitForURL((u) => !/signin/.test(String(u)), { timeout: 180000 });
    await page.addStyleTag({ content: HIDE });
    await settle(page, 6000);
    // The api gives a visitor the first unused name of a pool of six; when none is free it adds a
    // number ("Product & Design 5"), which then shows in the chat header of the picture.
    if (session?.team_name && /\s\d+$/.test(session.team_name)) {
        console.warn(
            `  ! The demo team is called "${session.team_name}": the pool of names ran out, so a number ` +
                "will show in the chats. Take the pictures on a database with no leftover demo teams."
        );
    }
    return { ctx, page, session };
}

// The desktop menu: its labels also appear elsewhere on screen. The chat page's group tab
// (142, 77) below is a fixed point, checked against the company demo (MIP-1710); the
// notification banner would move it, which is why HIDE hides it.
// The menu's tiles, top to bottom. Found by place in the menu, not by a point on the screen.
const RAIL = ["genos", "inbox", "chat", "tasks", "notes", "todo"];
const railTile = (page, key) => page.locator(".Sidebar li").nth(RAIL.indexOf(key));
const rail = async (page, lang, key) => {
    await page.keyboard.press("Escape");
    await railTile(page, key).click();
    await settle(page, 3500);
};

/** The product's own non-AI "What to do today" report, so the Inbox is not empty. */
async function seedReport(session) {
    if (!session) return;
    const headers = {
        Authorization: `Bearer ${session.access}`,
        "Content-Type": "application/json",
    };
    const made = await fetch(`${API}/schedules/`, {
        method: "POST",
        headers,
        body: JSON.stringify({
            team_id: session.team_id,
            name: "Morning plan",
            job: "what_to_do_today",
            params: {},
            frequency: "daily",
            timeOfDay: "09:00",
        }),
    }).then((r) => r.json());
    await fetch(`${API}/schedules/${made.schedule.id}/run/?team_id=${session.team_id}`, {
        method: "POST",
        headers,
    });
}

/** Connects Claude Code for the demo visitor and gives back its access token. Local api only. */
function connectClaudeCode(session) {
    const python = [
        "import secrets",
        "from django.utils import timezone",
        "from oauth2_provider.models import AccessToken, Application",
        "from origin.models.common.mcp_connection_models import McpConnection",
        "from origin.services import mcp_oauth",
        `user, team = ${JSON.stringify(session.user_id)}, ${JSON.stringify(session.team_id)}`,
        "app = Application.objects.create(client_id=secrets.token_urlsafe(24), name='Claude Code', client_type=Application.CLIENT_PUBLIC, authorization_grant_type=Application.GRANT_AUTHORIZATION_CODE, redirect_uris='http://localhost:8765/callback')",
        "McpConnection.objects.create(user_id=user, application=app, default_team_id=team, team_ids=[team], scope='write')",
        "raw = secrets.token_urlsafe(32)",
        "AccessToken.objects.create(user_id=user, application=app, token=raw, scope='mcp:read mcp:write', resource=[mcp_oauth.resource_for(None)], expires=timezone.now() + timezone.timedelta(hours=1))",
        "print('TOKEN=' + raw)",
    ].join("\n");
    const [command, ...rest] = API_SHELL;
    const made = execFileSync(command, [...rest, python]).toString();
    const token = /TOKEN=(\S+)/.exec(made)?.[1];
    if (!token) throw new Error(`No token from the api's shell: ${made}`);
    return token;
}

/**
 * What the person's AI app did today, written through the api's own MCP tools. The Inbox's "Agent
 * work" tab shows only this kind of record.
 */
async function seedAgentWork(session, lang) {
    const token = connectClaudeCode(session);
    let id = 0;
    const call = async (name, args) => {
        const url = `${API.replace(/\/api\/v2$/, "")}/api/public/v1/mcp?team_id=${session.team_id}`;
        const res = await fetch(url, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream",
            },
            body: JSON.stringify({
                jsonrpc: "2.0",
                id: ++id,
                method: "tools/call",
                params: { name, arguments: args },
            }),
        });
        const out = JSON.parse((await res.text()).replace(/^data: /, ""));
        const blocks = (out.result?.content ?? []).map((block) => block.text ?? "");
        if (out.error || out.result?.isError) {
            throw new Error(`${name}: ${blocks.join(" ") || JSON.stringify(out)}`);
        }
        // Beside the answer there may be a plain-words notice: the answer is the JSON block.
        for (const block of blocks) {
            const start = block.indexOf("{");
            try {
                if (start >= 0) return JSON.parse(block.slice(start));
            } catch {
                // Not this one.
            }
        }
        throw new Error(`${name}: no JSON in ${blocks.join(" ").slice(0, 400)}`);
    };
    const { work, launch } = UI[lang];
    const listed = await call("list_projects", {});
    const project = (listed.projects ?? listed).find((p) => (p.project_name ?? p.name) === launch);
    if (!project)
        throw new Error(`No "${launch}" project: ${JSON.stringify(listed).slice(0, 400)}`);
    const create = async (title) =>
        (
            await call("create_task", {
                project_id: project.project_id ?? project.id,
                title,
                assignee_id: session.user_id,
            })
        ).task_id;

    const [finishedTitle, finishedNote] = work.finished;
    const done = await create(finishedTitle);
    await call("update_task", { task_id: done, status: "Closed" });
    // The row shows the newest update: a comment, which is in the visitor's language.
    await call("add_comment", { task_id: done, body_text: finishedNote });
    for (const [title, note] of work.active) {
        const task = await create(title);
        await call("update_task", { task_id: task, status: "WIP" });
        await call("add_comment", { task_id: task, body_text: note });
    }
    const { title, ...question } = work.ask;
    const asked = await create(title);
    await call("add_comment", { task_id: asked, body_text: question.text, question });
}

/** The "Agent work" tab with today's record. Reached by clicks, so the sign-in survives. */
const agentWork = async (page, lang, session) => {
    await seedAgentWork(session, lang);
    await page.keyboard.press("Escape");
    await page.getByText(UI[lang].inbox, { exact: true }).last().click();
    await settle(page, 2500);
    await page.getByRole("tab").first().click();
    await settle(page, 2000);
    // The open questions behind "Needs you" are read again when the tab comes back to the front.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await settle(page, 5000);
    await page.addStyleTag({ content: HIDE });
};

/** The task table, staged once per session (the chevron clicks toggle, so they must not repeat). */
let tasksStaged = false;
const ensureTasks = async (page, lang) => {
    await page.keyboard.press("Escape");
    if (!tasksStaged) {
        await SCENES.tasks(page, lang);
    }
};

/**
 * What makes an answer unfit for a public picture: a citation that failed to resolve (the leftovers
 * print as "[,]", or "()" / "（）" in Japanese), the model giving up on part of the question, or the
 * demo account's synthetic address showing in a tool step.
 */
const WEAK_ANSWER =
    /\[\s*,?\s*\]|[（(]\s*[）)]|could not|couldn't|見つかりません|取得できません|demo\+[0-9a-f]+@/i;

/** Ask Genos one question and wait for the finished answer; retry when the model gave a weak one. */
const askGenos = async (page, lang, question, { expect, attempts = 5 }) => {
    const input = () =>
        page
            .getByPlaceholder(
                /Search chats, tasks, notes|チャット、タスク、ノートを検索|follow-up|フォローアップ/
            )
            .first();
    for (let i = 0; i < attempts; i += 1) {
        if (i > 0) {
            await page
                .getByText(/^(New chat|新しいチャット)$/)
                .first()
                .click();
            await settle(page, 1500);
        }
        await input().click();
        await input().fill(question);
        await input().press("Enter");
        await page
            .waitForFunction((re) => new RegExp(re).test(document.body.innerText), expect, {
                timeout: 120000,
            })
            .catch(() => {});
        await settle(page, 2000);
        const text = await page.evaluate(() => document.body.innerText);
        // A citation that failed to resolve renders as "[,]"; "could not" means the model gave up on part of it.
        if (!WEAK_ANSWER.test(text)) return;
    }
    throw new Error(
        `No clean answer to "${question}" after ${attempts} attempts; retake it, or pick another question.`
    );
};

/**
 * Pick the Tasks sidebar's project by its row, not by its name text (MIP-1710). A department chip
 * now sits in the row and, in Japanese, pushes the name out of its clipped box: the text is found
 * but "not visible", so a click on it times out. The row is a button that contains the name.
 */
const openProject = async (page, lang, name = UI[lang].project) => {
    const rows = page.getByRole("button").filter({ hasText: name });
    const found = await rows.count();
    if (found !== 1) {
        throw new Error(`Expected one sidebar row for "${name}", found ${found}.`);
    }
    await rows.first().click({ position: { x: 24, y: 8 } }); // left of the chip, on the row
};

/** Open the next collapsed row of the task table (the milestone first, then its first parent). */
const expandNextRow = async (page) => {
    const row = page.locator('.task-table-row[aria-expanded="false"]').first();
    // The chevron is found by its icon: its label ("Expand", "拡大する") is translated.
    await row
        .locator("button")
        .filter({ has: page.locator('svg[data-testid="KeyboardArrowRightRoundedIcon"]') })
        .click();
};

/**
 * The task panel as the hero picture shows it (MIP-1611): the Activity tab open and the task's body
 * (details, description, sub-tasks) folded away, so the title sits right above the tab strip. The app
 * cannot show both in one window, because that body is taller than the screen; nothing in the picture
 * is edited, it is the same panel with that block hidden. Returns where the callouts point (page
 * pixels) and throws unless the feed has rows with Claude's mark AND rows without it.
 */
const recordPanel = async (page, lang, { phone = false } = {}) => {
    await page.getByText(UI[lang].activityTab, { exact: true }).first().click();
    await settle(page, 2000);
    const folded = await page.evaluate(() => {
        const tabs = [...document.querySelectorAll('[role="tablist"]')].find((list) =>
            /Activity|アクティビティ/.test(list.textContent ?? "")
        );
        if (!tabs) return "No tab strip with an Activity tab.";
        // Walk up from the tab strip to the level where a sibling is taller than 400px: that is
        // the body block (details, description, sub-tasks). Hide it.
        let block = tabs;
        while (block.parentElement) {
            const tall = [...block.parentElement.children].filter(
                (c) => c !== block && c.getBoundingClientRect().height > 400
            );
            if (tall.length === 1) {
                tall[0].style.display = "none";
                return null;
            }
            block = block.parentElement;
        }
        return "Could not find the task body to fold away.";
    });
    if (folded) throw new Error(folded);
    if (phone) {
        // 390 px is too narrow for four tab labels (in Japanese they wrap letter by letter), so the
        // strip keeps only the open tab. Desktop keeps the whole strip.
        await page.evaluate(() => {
            for (const tab of document.querySelectorAll('[role="tab"][aria-selected="false"]')) {
                if (/Comments|Notes|Attachments|コメント|ノート|添付/.test(tab.textContent ?? ""))
                    tab.style.display = "none";
            }
        });
    }
    await settle(page, 1200);
    const feed = await page.evaluate(() => {
        const tabs = [...document.querySelectorAll('[role="tablist"]')].find((list) =>
            /Activity|アクティビティ/.test(list.textContent ?? "")
        );
        // The feed is the tab strip's block: climb until a parent also holds the task's header.
        let block = tabs.parentElement;
        for (
            let i = 0;
            i < 6 && block.parentElement && block.getBoundingClientRect().height < 250;
            i++
        )
            block = block.parentElement;
        const visible = (e) => e.getClientRects().length > 0;
        const leaves = [...block.querySelectorAll("*")].filter(
            (e) => visible(e) && e.children.length === 0 && (e.textContent ?? "").trim()
        );
        const names = leaves.filter((e) => /^(Sam Taylor|佐藤 結衣)$/.test(e.textContent.trim()));
        const marks = [...block.querySelectorAll('[data-via-app="claude"]')].filter(visible);
        const box = (e) => {
            const b = e.getBoundingClientRect();
            return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
        };
        // Each feed row, top to bottom: its name, whether it carries a mark, and where its text ends
        // (the rightmost text of the row, leaving out the time stamp that sits at the far right).
        const rows = names.map((name) => {
            let row = name;
            while (row.parentElement && row.getBoundingClientRect().height < 30)
                row = row.parentElement;
            // The row is the lowest ancestor that is as wide as the feed and has a time stamp.
            while (
                row.parentElement &&
                row.getBoundingClientRect().width < block.getBoundingClientRect().width * 0.8
            )
                row = row.parentElement;
            const parts = leaves
                .filter((e) => row.contains(e))
                .map(box)
                .sort((a, b) => a.right - b.right);
            const text = parts.length > 1 ? parts.slice(0, -1) : parts;
            const mark = [...row.querySelectorAll('[data-via-app="claude"]')].find(visible);
            return {
                marked: Boolean(mark),
                mark: mark ? box(mark) : null,
                end: Math.max(...text.map((p) => p.right)),
                top: name.getBoundingClientRect().top,
                mid: (name.getBoundingClientRect().top + name.getBoundingClientRect().bottom) / 2,
            };
        });
        return { marks: marks.length, rows };
    });
    const marked = feed.rows.filter((r) => r.marked);
    const plain = feed.rows.filter((r) => !r.marked);
    if (!marked.length || !plain.length) {
        throw new Error(
            `The Activity feed must show some rows with Claude's mark and some without: ${feed.marks} marks in ${feed.rows.length} rows. Is the api on the demo-agent-records seed?`
        );
    }
    const first = marked[0];
    const you = plain[0];
    return {
        points: {
            claude: { x: first.mark.right, y: (first.mark.top + first.mark.bottom) / 2 },
            you: { x: you.end, y: you.mid },
        },
    };
};

/** Scenes: each stages the page and returns; the runner takes the picture. */
const SCENES = {
    tasks: async (page, lang) => {
        tasksStaged = true;
        await rail(page, lang, "tasks");
        await openProject(page, lang);
        await settle(page, 3500);
        // Open the milestone, then its first parent, so the table shows the tree
        // (statuses, tags, effort, sub-tasks) instead of two collapsed lines.
        await expandNextRow(page);
        await settle(page, 1500);
        await expandNextRow(page);
        await settle(page, 1500);
        const shown = await page.locator(".task-table-row").count();
        if (shown < 5) throw new Error(`The task tree did not open: ${shown} rows are showing.`);
        await page.mouse.move(900, 760);
        await settle(page, 800);
    },
    task: async (page, lang) => {
        await ensureTasks(page, lang);
        await page.getByText(UI[lang].table, { exact: true }).first().click();
        await settle(page, 2500);
        // The title is click-to-edit; the open icon beside the id opens the task. The row is
        // found by its title, so it does not matter where the table puts it.
        const row = page.locator(".task-table-row").filter({ hasText: UI[lang].task });
        const found = await row.count();
        if (found !== 1) throw new Error(`Expected one row for ${UI[lang].task}, found ${found}.`);
        await row
            .locator("button")
            .filter({ has: page.locator('svg[data-testid="OpenInNewIcon"]') })
            .click();
        await settle(page, 4500);
        // The task's own panel is showing: its title is in the page twice (row and panel).
        if ((await page.getByText(UI[lang].task).count()) < 2) {
            throw new Error(`The task panel did not open for ${UI[lang].task}.`);
        }
    },
    // The hero picture of /home (MIP-1611): one task of the demo's "Launch plan" project, showing its
    // TITLE and its Activity feed together, where some rows were written through a connected Claude
    // app (they carry Claude's round mark) and some by the person (no mark). genos-api
    // `demo_launch_plan` seeds exactly that (v2 sign-in only). The scene refuses to take the picture
    // unless the feed has a Claude mark AND a row without one, so a retake against an api without the
    // seed fails instead of producing an unlabelled hero. It also reports where the mark and a row
    // without it are, so the callouts the page draws over the picture stay aligned (see the check in
    // the run loop). The `-dark` and `-phone` names are the same scene in other windows.
    record: async (page, lang) => {
        await rail(page, lang, "tasks");
        await openProject(page, lang, UI[lang].launch);
        await settle(page, 3500);
        await expandNextRow(page);
        await settle(page, 1500);
        const row = page.locator(".task-table-row").filter({ hasText: UI[lang].recordTask });
        const found = await row.count();
        if (found !== 1)
            throw new Error(`Expected one row for ${UI[lang].recordTask}, found ${found}.`);
        await row
            .locator("button")
            .filter({ has: page.locator('svg[data-testid="OpenInNewIcon"]') })
            .click();
        await settle(page, 4500);
        return recordPanel(page, lang);
    },
    // The same task in the phone layout: the project's milestone card opens the milestone, whose list
    // holds the task.
    "record-phone": async (page, lang) => {
        await page.goto(`${BASE}/workspace/tasks`, { waitUntil: "load" });
        await page.addStyleTag({ content: HIDE });
        await settle(page, 6000);
        await page.getByText(UI[lang].launch, { exact: true }).first().waitFor({ timeout: 15000 });
        await page.getByText(UI[lang].milestone).first().click();
        await settle(page, 3000);
        await page.getByText(UI[lang].recordTask).first().click();
        await settle(page, 4000);
        return recordPanel(page, lang, { phone: true });
    },
    board: async (page, lang) => {
        await ensureTasks(page, lang);
        await page.getByText(UI[lang].board, { exact: true }).first().click();
        await settle(page, 3500);
        await page.getByText(UI[lang].showTasks, { exact: true }).first().click();
        await settle(page, 2500);
    },
    note: async (page, lang) => {
        await rail(page, lang, "notes");
        await page.getByText(UI[lang].priorities, { exact: true }).first().click();
        // The body comes from the collab server; an empty editor means it is not running.
        await page
            .waitForFunction(
                () =>
                    (document.querySelector(".ProseMirror")?.textContent ?? "").trim().length > 80,
                null,
                { timeout: 30000 }
            )
            .catch(() => {
                throw new Error("The note body did not load: is the collab server running?");
            });
        await settle(page, 1500);
    },
    chat: async (page, lang) => {
        await rail(page, lang, "chat");
        await page.mouse.click(142, 77);
        await settle(page, 2000);
        await page.getByText(UI[lang].general).first().click();
        await settle(page, 4000);
        await page.keyboard.press("Escape");
        await settle(page, 800);
        // The conversation starts where the composer starts, wherever the list column ended up.
        const composer = await page.locator('[class*="bn-chat-editor-box"]').first().boundingBox();
        return composer ? { x: Math.max(0, Math.round(composer.x) - 18) } : undefined;
    },
    "tasks-dark": async (page, lang) => SCENES.tasks(page, lang),
    "record-dark": async (page, lang) => SCENES.record(page, lang),
    "record-phone-dark": async (page, lang) => SCENES["record-phone"](page, lang),
    "agent-work": agentWork,
    "agent-work-dark": agentWork,
    "agent-work-phone": agentWork,
    "agent-work-phone-dark": agentWork,
    // Phone: no rail, so go by URL; the table becomes a list.
    "phone-tasks": async (page) => {
        await page.goto(`${BASE}/workspace/tasks`, { waitUntil: "load" });
        await page.addStyleTag({ content: HIDE });
        await settle(page, 6000);
    },
    "phone-chat": async (page, lang) => {
        await page.goto(`${BASE}/workspace/chat/gm`, { waitUntil: "load" });
        await page.addStyleTag({ content: HIDE });
        await settle(page, 5000);
        await page.getByText(UI[lang].general).first().click();
        await settle(page, 4500);
    },
    ask: async (page, lang) => {
        // A taller window, so the whole answer (steps, text and source chips) fits one picture.
        await page.setViewportSize({ width: 1440, height: 1100 });
        await rail(page, lang, "genos");
        await settle(page, 15000); // the post-signin reindex has to land before Genos can find anything
        await askGenos(page, lang, UI[lang].ask, { expect: "Answered in|で回答" });
        // Scroll the thread so the picture starts at the question, not halfway through the tool steps.
        await page.evaluate(() => {
            const nodes = [...document.querySelectorAll("*")].filter(
                (e) => e.scrollHeight > e.clientHeight + 40
            );
            for (const n of nodes) n.scrollTop = 0;
        });
        await settle(page, 800);
    },
    approval: async (page, lang) => {
        await rail(page, lang, "genos");
        await page
            .getByText(/^(New chat|新しいチャット|Back to search|検索に戻る)$/)
            .first()
            .click()
            .catch(() => {});
        await settle(page, 1500);
        await askGenos(page, lang, UI[lang].write, { expect: "Approve|承認する", attempts: 5 });
    },
    todo: async (page, lang) => {
        await rail(page, lang, "todo");
        await settle(page, 2500);
    },
    inbox: async (page, lang, session) => {
        await seedReport(session);
        await rail(page, lang, "inbox");
        await page.reload({ waitUntil: "load" });
        await page.addStyleTag({ content: HIDE });
        await settle(page, 6000);
    },
};

const workdir = mkdtempSync(join(tmpdir(), "lp-shots-"));
const toWebp = (png, name, lang, size, scale) => {
    const dir = join(OUT, lang);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${name}${scale === 2 ? "@2x" : ""}.webp`);
    const w = size.width * scale;
    const h = size.height * scale;
    execFileSync("cwebp", [
        "-quiet",
        "-q",
        "82",
        "-resize",
        String(w),
        String(h),
        png,
        "-o",
        file,
    ]);
    return file;
};

// `shots.json` is what the pages render with and says which part of the window each shot shows.
const SHOTS = JSON.parse(
    readFileSync(new URL("../src/lp/kit/shots.json", import.meta.url), "utf8")
);

/**
 * The callouts the page draws over a picture point at fractions of it (`callouts` in shots.json). Where
 * the mark and a row without it ended up this time is measured and compared with what is declared, so a
 * retake that moved them fails loudly instead of leaving a label pointing at nothing. Without a declared
 * value the measurement is only printed, to paste in.
 */
const CALLOUTS_FROM = { "record-dark": "record" };
const checkCallouts = (name, lang, shot, points) => {
    const measured = Object.fromEntries(
        Object.entries(points).map(([key, p]) => [
            key,
            {
                x: Number(((p.x - shot.x) / shot.width).toFixed(3)),
                y: Number(((p.y - shot.y) / shot.height).toFixed(3)),
            },
        ])
    );
    const owner = SHOTS[CALLOUTS_FROM[name] ?? name];
    const declared = { ...owner, ...owner?.[lang] }.callouts;
    console.log(`  ${lang}/${name} callouts measured: ${JSON.stringify(measured)}`);
    if (!declared) return;
    for (const [key, m] of Object.entries(measured)) {
        const d = declared[key];
        if (!d || Math.abs(d.x - m.x) > 0.04 || Math.abs(d.y - m.y) > 0.04) {
            throw new Error(
                `${lang}/${name}: the "${key}" callout is declared at ${JSON.stringify(d)} but the picture has it at ${JSON.stringify(m)}. Update callouts in src/lp/kit/shots.json.`
            );
        }
    }
};

/** What to take, in which browser: desktop light, desktop dark, phone. */
const PLAN = [
    {
        viewport: DESKTOP,
        dark: false,
        scenes: [
            "tasks",
            "board",
            "task",
            "record",
            "note",
            "chat",
            "todo",
            "inbox",
            "ask",
            "approval",
        ],
    },
    { viewport: DESKTOP, dark: true, scenes: ["tasks-dark", "record-dark"] },
    { viewport: PHONE, dark: false, scenes: ["phone-tasks", "phone-chat", "record-phone"] },
    { viewport: PHONE, dark: true, scenes: ["record-phone-dark"] },
    // A narrower window than the others: the picture is drawn at half the page's width, so its
    // text has to start out larger to be read there. One visitor each: the scene writes tasks.
    { viewport: NARROW_DESKTOP, dark: false, scenes: ["agent-work"] },
    { viewport: NARROW_DESKTOP, dark: true, scenes: ["agent-work-dark"] },
    { viewport: PHONE, dark: false, scenes: ["agent-work-phone"] },
    { viewport: PHONE, dark: true, scenes: ["agent-work-phone-dark"] },
];

const browser = await chromium.launch({ executablePath: findChrome() });
try {
    for (const lang of LANGS) {
        for (const run of PLAN) {
            const wanted = run.scenes.filter((name) => !ONLY || ONLY.has(name));
            if (!wanted.length) continue;
            tasksStaged = false;
            const { ctx, page, session } = await signInToDemo(
                browser,
                lang,
                run.viewport,
                run.dark
            );
            for (const name of wanted) {
                if (!SHOTS[name]) throw new Error(`${name} is not in src/lp/kit/shots.json`);
                const { width, height, x, y } = SHOTS[name];
                const shot = { width, height, x, y, ...SHOTS[name][lang] };
                // A scene may say where its picture starts (a pane that moves with the layout).
                const staged = await SCENES[name](page, lang, session);
                if (staged && typeof staged.x === "number") shot.x = staged.x;
                if (staged?.points) checkCallouts(name, lang, shot, staged.points);
                await page.mouse.move(run.viewport.width - 20, run.viewport.height - 5); // no hover tooltips in the picture
                await settle(page, 700);
                const png = join(workdir, `${lang}-${name}.png`);
                // Cut at the browser (2x), so the picture is exact and never re-encoded twice.
                await page.screenshot({
                    path: png,
                    clip: { x: shot.x, y: shot.y, width: shot.width, height: shot.height },
                });
                toWebp(png, name, lang, shot, 2);
                toWebp(png, name, lang, shot, 1);
                await page.setViewportSize(run.viewport);
                console.log(`${lang}/${name}`);
            }
            await ctx.close();
        }
    }
} finally {
    await browser.close();
    rmSync(workdir, { recursive: true, force: true });
}
