---
id: connecting
title: Connecting Genos to other tools: API, MCP, and realtime
settings: [developer, integrations]
---

## Connect an AI app (no API key)

You can let an AI app such as Claude or ChatGPT work in Genos as you. The app signs in with your Genos account, so you do not need an API key. When you approve the connection, you choose which teams the app may use and what it may do. Deleting stays off unless you tick it.

The quickest way is Settings → Developer → Connected apps → "Connect your AI". It has one tab per app (Claude Code, claude.ai & Desktop, ChatGPT), each with its steps and the exact address to paste. It also shows whether an app is connected and when one last did something in Genos.

New here? The panel's **Connect Claude** link, or **Give Claude a real job** once an app is connected, opens the same steps one page at a time, until Claude has written its first record. They also open by themselves when Genos makes your first workspace.

The [quick start guide](https://genosai.dev/docs/quick-start) shows each step with pictures: connecting, what /genos:setup does, and what Claude then keeps in Genos.

The address looks like `https://<your Genos API address>/api/public/v1/mcp/core`. Copy it from the panel. Paste the whole address, including the path at the end, with no slash and nothing after it. Without the full path, Claude says it signed in and then reports that Genos refused its request.

**Claude Code**

You connect once, in two steps.

1. In Claude Code, in a terminal, run the two commands shown in the panel. They add the Genos plugin. If you are asked where to install it, choose Install for you. Then run /mcp, sign in to Genos, and choose the team and what Claude may do.

    In VS Code the two commands do not work. Type /plugins instead. Under Marketplaces, add `genos-tech/genos-claude-plugin`. Then under Plugins, install genos (from genos) and choose Install for you. To update it later, use the refresh icons in the same window.

2. Run /genos:setup, then start a new session. Setup checks the connection. If you say yes, it saves the Genos rules to your memory file. It also suggests a skill pack for your work, which is optional.

If the computer has no browser (SSH, a server), /mcp shows a sign-in address. Open it on another computer, then paste back the full address your browser ends on, within a minute of pressing Allow.

If you do not want the plugin, run the one terminal command the panel also shows, `claude mcp add --transport http genos <address>`, then /mcp. It connects Genos without the skills. The plugin adds ready-made skills you call by name, such as /genos:catchup.

**claude.ai and Claude Desktop**

1. Open [Genos in the Claude directory](https://claude.ai/directory/connectors/genos). It is a Community connector. Press Connect to Claude or Add, whichever the page shows.
2. Sign in to Genos when Claude asks. Choose the team and what Claude may do, then press Allow. That is all.

If you cannot find Genos, or your organization limits the directory, add it by its address instead. In Claude, open Plugins. If your sidebar shows Customize instead, open Customize, then Connectors. Press Add, then Add custom connector, paste the address from the panel, press Continue, then Add. Then sign in as in step 2.

The plugin is optional here. To add it, open [the Genos plugin in Claude's directory](https://claude.ai/customize/plugins/id/b148d850-07a6-453e-9d75-ac961d86c1fa%40anthropic-plugin-directory?via=directory) and press Add or Install, whichever the page shows. If you cannot find it, or your organization limits the directory, download the zip from the panel instead, open Plugins (or Customize, then Plugins), press Add, then Upload plugin.

**ChatGPT**

Genos is being listed in ChatGPT's directory. Until it is listed, on a ChatGPT plan that allows custom MCP servers, add one with the address and choose sign-in with OAuth. Then sign in to Genos and press Allow. This path has not been tested end to end with ChatGPT yet.

**What to know**

- Connecting an AI app needs the Core plan or above. On Free, the approval page says it is not on your plan. An app you connected earlier shows as Paused, and it works again once you are on Core or above. Genos can also pause a key or app after unusual activity; that one has a **Re-enable** button (see "API keys and webhooks, step by step").
- Before you approve an app, Genos asks for your password again ("Confirm it's you"). It does not ask again for 10 minutes. Accounts that sign in with Google or GitHub have no password, so they are not asked. Genos also emails you when a new app is connected to your account.
- Manage your apps under Settings → Developer → Connected apps. For each app you can change what it may do, add or remove teams, pick the default team, or press Revoke. A revoked app stops working on its next request.
- The app only sees what you can see in the teams you chose.
- When your Genos uses AI credits, a search by an AI app spends your credits, like a question asked in Genos. If you have no credits left, the search still answers, as a plain search.

## What an AI app keeps, and who sees it

- **What it keeps:** what the app writes into Genos, such as tasks, comments and notes. Genos does not receive your conversation with the app. The app is asked not to write passwords or keys, but Genos does not check. If one slips in, change the password, and erase the text with **Delete permanently**.
- **Who sees it:** whoever could see it if you had written it. Everyone who can open a project sees its tasks; only members can open a private project. My Notes are private to you.
- **Two clients:** the app can read everything you can see in the teams you allow, not just one project. If it must never see two clients together, give each client its own team and allow only one.
- **Correct it:** edit a task or note like any other. Earlier versions are kept for a while, so editing alone does not erase anything.
- **Delete it:** open the item's menu and choose **Delete permanently**.
- **Stop it:** in Settings → Developer → Connected apps, press **Change** and untick **Make changes**. The app can then only read.
- **Disconnect it:** press **Revoke**. The app stops on its next request. What it already wrote stays.

## Who this page is for

This page is for anyone connecting Genos to something else: an AI app, a script, or another service. The section above needs no programming. If none of this is you, skip this page; nothing else in Genos depends on it.

An AI app or an API key acts as the person who connected or created it, so it only sees what that person can see. The realtime stream acts as whoever is signed in. Webhooks work the same way: a team owner or editor adds one, and it sends events from the projects and chats that person is in.

## Scripts and automation (API key)

Everything from here to the end of this page is the API-key way. It is for a script, another app, or an AI agent that cannot sign in to Genos.

## Key or sign-in: which one to use

Both ways reach the same Genos. They differ in what comes with them.

|                                                                        | Sign-in (plugin)                                             | API key                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------- |
| Genos tools                                                            | All, day-to-day tools at `/mcp/core`                         | All, the whole catalog at `/mcp`       |
| The 3 server commands (`catch_me_up`, `plan_my_day`, `make_html_note`) | Yes                                                          | Yes                                    |
| Genos Hub skills (ask in words, for example "run my triage skill")     | Yes                                                          | Yes                                    |
| The `/genos:` skills and the role packs                                | Yes                                                          | No                                     |
| `/genos:setup` rules and hooks, in Claude Code                         | Yes                                                          | No                                     |
| Made for                                                               | A person working in Claude Code, claude.ai or Claude Desktop | Scripts, CI and agents with no browser |

If you work in Claude Code, claude.ai or Claude Desktop, use sign-in: it is the way to get the `/genos:` skills. Keep keys for scripts, CI and agents with no browser.

Never connect both. With both, every Genos tool appears twice. If you connected with a key and now want the skills, run `claude mcp remove genos` first, then follow the Claude Code steps at the top of this page.

## Getting a key

- Create keys in Settings → Developer → API keys. A key is shown once, when you create it. Copy it then, because you cannot read it again later. Revoke a key at any time, and it stops working on its next request.
- Choose Read or Read & write. A Read key sees what you can see and changes nothing. A Read & write key can also create and update.
- Keys made on that screen are personal. They act as you in every team you belong to, so each request has to name the team it means. Team keys, which are tied to one team, can only be made through the API, and only by a team owner or editor. Owners and editors see every team key under Team API keys.

"API keys and webhooks, step by step" has the details.

## Which one to use

- **The REST API**: for a script or another app that reads or creates Genos data when it needs to. It covers your projects, their tasks, and creating or updating single tasks. Use it for reports, imports, and anything you run on a schedule.
- **Webhooks**: when you would rather Genos told you. A team owner or editor gives Genos a public https address. Genos posts there when tasks change, or when messages arrive in the channels they choose.
- **MCP with an API key**: for an AI agent that cannot sign in. Add Genos to the agent as an HTTP MCP server at `https://<your Genos API address>/api/public/v1/mcp?team_id=<your team's id>`, with no slash before the question mark. Send the header `Authorization: ApiKey <your key>`. The scheme is the word ApiKey, not Bearer. A team key does not need the `team_id` part. MCP needs the Core plan or above.
- **The realtime stream**: for something live, such as a dashboard or a bot that reacts the moment a message arrives. It carries the same live events the Genos app uses: messages, reactions, read receipts and who is online. It signs in with a Genos login, not an API key. Use realtime where a person is signed in, and webhooks for one server talking to another.

## What an AI app can do

The address in the "Connect your AI" panel (ending in `/mcp/core`) gives an app the tools for day-to-day work: tasks, comments, notes, milestones, inbox, mentions, to-dos and calendar events. The full address (ending in `/mcp`) offers the whole catalog of tools. Eleven of those appear only when your Genos has the matching feature turned on. Read access lets an app read; "Make changes" lets it write; deleting needs its own tick. In chat, an app can read, and can leave a draft above the message box for you to send. It cannot send, edit or delete a chat message. A report schedule that an app sets up or runs can still post its report to a chat.

## Checking it works

Start with `GET /api/public/v1/me/`. It returns the person, the key's name and scope, and the key's team. For a personal key the team is empty. That means you must name the team on each request yourself.

- The "Read the API docs →" link in Settings → Developer opens the Genos Developers page. It is the full reference for the REST API, MCP, webhooks and realtime events, with examples.

## Other connections

- Google: connect it in Settings → Integrations for Google Calendar.
- GitHub: connect it in Settings → Integrations to link pull requests to tasks.
- There are no live connections to Slack, Notion, Jira or Asana. You can import from them: tasks from a CSV, Jira or Notion export ("Import tasks from CSV…" in a project's menu), a whole Notion export folder as notes (Notes → Import → Whole folder), and, for a team owner, a Slack export as group chats ("Import from Slack…" in Team Profile).
