<!-- Generated from genos-docs/marketing/blog/two-ai-agents-one-task.md. Run npm run blog:sync; do not edit this copy directly. -->

![A task table in Genos: one task shows two Claude marks, and the hover lists both sessions as just now, with the note that it is a hint and not a lock](/lp/guide/en/blog-two-agents.webp)

You ask Claude on the web to tidy this week's tasks. A teammate has another AI app drafting comments on some of the same tasks. Your Claude Code session from this morning is still open in a terminal. Nobody knows about anybody else.

## Why it is hard

An AI session knows a task as it was when it last read it. It cannot tell that another session wrote a comment ten minutes ago, and you cannot tell either: the work shows up as comments and status changes, but who was working there a moment ago is not on screen.

So two sessions answer the same question twice, or one overwrites the other's status. The usual fix, a lock or an "I'm on it" flag, goes stale the moment someone closes a window.

## How Genos helps

Genos already records the calls of connected AI apps. This feature reads that record, so nobody sets or clears anything.

**A mark on the task.** When a connected AI app has worked on a task in the last 30 minutes, a small round mark of that app (Claude, ChatGPT or a generic AI mark) sits on the task: on its card, in the list, in the table and on the open task. It shows at most two marks, then +N. It fades as it gets older and disappears by itself. Hover or tap it and each session is listed with whose agent it is and how many minutes ago it was there.

**What changed since you looked.** When an AI app opens a task, the answer carries two extra things: the other AI sessions that were recently on it, and what changed since this app last read the task. That covers new comments, status and other field changes, edits to the description and answers to questions, each marked as made by a person, an agent or an automation. The first time an app reads a task, it is told it is a first look. Two Claude Code windows on the same sign-in count as one session, so they are not listed to each other: give each its own task.

It is a hint, never a lock. The mark does not block anyone and does not change the status, and a session may have stopped. The agent is told: if unsure whether someone is still on it, ask the person, and do not wait.

Privacy comes first. Your own agents show from their reads and writes. A teammate's agent shows only when it wrote something; what it merely read stays private. You see marks only on tasks you can open, in the team you are in.

## What you get

- **A look before you start.** A mark on a task tells you an agent was just there, before you hand it to yours.
- **Agents that read first.** Your AI sees what changed instead of working from a stale picture.
- **No lock to forget.** Nothing to release.
- **Reads stay private.**

This is about AI sessions only. Work done by people alone shows no mark, and a mark means "a call in the last 30 minutes", not "still working". To see what an AI wrote afterwards, read [See what your AI wrote](/blog/see-what-your-ai-wrote).

## How to start

1. Connect your AI app in **Settings → Developer** (Core plan or above). [Connect Claude without an API key](/blog/connect-claude-without-an-api-key) shows how.
2. Let two sessions work on tasks of the same team, then look for the mark on the task.
3. Ask your AI: "What changed on this task since you last looked?"
