<!-- Generated from genos-docs/marketing/blog/install-genos-plugin-claude-code.md. Run npm run blog:sync; do not edit this copy directly. -->

![Settings, Connected apps, Connect your AI: the Claude Code tab with the two commands that add and install the Genos plugin](/lp/guide/en/connect.webp)

You want Claude Code to work from your real tasks, not from what you paste in. You heard Genos has a plugin with ready-made commands. You also know how plugins go: you install one, it works for a month, and then you are three versions behind without knowing it.

## Why it is hard

Setting up a connector by hand means finding an address, adding it, signing in and then explaining your habits to Claude again. Keeping it current is a second chore that nobody schedules.

Third-party plugin sources are not updated by Claude Code on their own by default (see [Claude Code's plugin docs](https://code.claude.com/docs/en/discover-plugins)). So the skills you rely on can quietly age.

## How Genos helps

In a terminal, the Genos plugin is two commands in Claude Code:

```flow
Add the plugin
Sign in with /mcp
Run /genos:setup
Update, then /genos:sync
```

1. Run `/plugin marketplace add genos-tech/genos-claude-plugin`, then `/plugin install genos@genos`. In VS Code, type `/plugins` instead: add `genos-tech/genos-claude-plugin` under Marketplaces, then under Plugins install genos (from genos).
2. Run `/mcp` and sign in to Genos with your own account. You choose the team and what Claude may do. There is no API key.
3. Run `/genos:setup`. It checks the connection and, only after you say yes, saves the Genos working rules to the memory file you pick.

In a terminal, keeping it current takes one switch, once: **/plugin → Marketplaces → genos → auto-update**. After a session starts, Claude Code then fetches new versions of the plugin. Load one with `/reload-plugins` or by starting a new session, then run `/genos:sync`. It shows what changed in your rules and replaces only the Genos block after your yes. Your own lines stay.

A small hook also tells you, at most once a day, when a newer plugin version is published. `GENOS_HOOKS=off` turns it off.

## What you get after the install

The plugin brings 18 skills you call by name, such as `/genos:catchup` for what needs you today, `/genos:create-task`, `/genos:plan-project`, `/genos:record-decision`, `/genos:meeting-notes` and `/genos:handoff`. Claude also picks one up by itself when your request matches.

That means:

- A morning catch-up and an evening wrap-up in one command each.
- Tasks created with a place and links, not loose.
- Decisions and hand-offs written where your team can find them.

On claude.ai or Claude Desktop, the **Connect your AI** panel starts from Claude's directory instead, and keeps the zip as a fallback. That edition has 17 skills, no hooks, and its setup writes no files.

## How to start

1. Open **Settings → Developer → Connected apps → Connect your AI** and choose **Claude Code**.
2. Add the plugin as above, then run `/mcp` and `/genos:setup`. In a terminal, turn on auto-update once.
3. Ask: `/genos:catchup`.

Genos needs the Core plan or above. For the key-free sign-in, read [Connect Claude without an API key](/blog/connect-claude-without-an-api-key). Skills you write yourself in Genos are a different thing: see [Type / to repeat what works](/blog/run-a-skill-with-slash).
