<!-- Generated from genos-docs/marketing/blog/ai-work-log.md. Run npm run blog:sync; do not edit this copy directly. -->

![A Genos task's activity: the comment Claude wrote carries Claude's mark, the user's own changes do not](/lp/shots/en/record.webp)

It is six o'clock. You did a lot today, and if someone asks what, you will reconstruct it from chat, tabs and memory. Tomorrow morning you will do it again to work out where you were.

## Why it is hard

Writing a daily log is easy to agree with and easy to skip. It asks you to repeat what you already did, at the moment you have the least energy for it. So statuses stay "in progress" for days and the reason behind a choice is lost.

## How Genos helps

If your work is in Genos, much of the log already exists: tasks you changed or commented on, notes you edited, to-dos you finished.

```flow
Ask Claude to wrap up the day
It reads what you changed
You accept the fixes
Tomorrow's first step is ready
```

With the Genos plugin, type `/genos:wrapup`. Claude sums up your day in a few lines and lists what no longer looks true, such as a task marked in progress that nobody touched. It proposes status changes, short comments and to-dos for tomorrow, then asks before applying them.

Without the plugin, ask in your own words: "What did I do today in Genos, and which of my tasks need an update?"

## What you get

- **A record without a writing session.** You correct a draft instead of starting from nothing.
- **Statuses your team can believe.**
- **An easy restart.** The first step for tomorrow is written down.

This is a record of work saved in Genos, not time tracking. It does not watch your screen or measure hours, and it cannot know about work you did elsewhere unless you add it.

What Claude writes is marked in Genos, so you can tell it from your own words. A connected app writes at once within the access you gave it, so read the list before you say yes.

Connected AI apps need the Core plan or above.

## How to start

1. Connect Claude under **Settings → Developer → Connected apps**.
2. Add the Genos plugin. In Claude Code, run the two commands shown there. On claude.ai, add it from [Claude's directory](https://claude.ai/customize/plugins/id/b148d850-07a6-453e-9d75-ac961d86c1fa%40anthropic-plugin-directory?via=directory).
3. At the end of today, run the wrap-up and fix one thing it finds.
