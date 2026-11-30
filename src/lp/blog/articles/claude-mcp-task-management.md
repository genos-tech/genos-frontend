<!-- Generated from genos-docs/marketing/blog/claude-mcp-task-management.md. Run npm run blog:sync; do not edit this copy directly. -->

![The task graph: tasks joined by lines that show sub-tasks and what blocks what](/lp/guide/en/graph.webp)

You connected Claude to the tool where your tasks live, perhaps Notion or something else, over MCP. Claude can now read and write them. A few weeks in, the question changes from "does it connect?" to "can the team trust the list?"

## Why it is hard

A connection lets Claude change data. It does not by itself make the list reliable. Someone has to notice when a task is blocked, tell Claude's writing from a person's, and decide how much access it should have.

## Four questions to ask of any setup

- **Does everyone see the same tasks?** The plan Claude writes should be the list your team works from.
- **Does waiting work show up?** When one task depends on another, the status should say so without anyone remembering.
- **Can you tell who wrote what?** You need to see which comment came from an AI app.
- **Can you limit and end access?** Choose what it may do, and cut it off in one step.

## How Genos answers them

```flow
Sign in, no API key
Claude writes to shared tasks
Blocked work shows as Blocked
Marked writes you can review
```

Tasks, chat and notes are in one workspace that your team already reads. Mark what a task is **Blocked by**, and Genos sets it to Blocked until the blocker closes. A connected app's writes are marked in task history, comments and note history. When you connect, you choose the teams and the access; deleting stays off unless you tick it, and **Revoke** ends it.

A connected app writes at once, within that access. It does not wait for an approval inside Genos.

## What you get

- **One place to look** for the plan, the discussion and the reason.
- **Less checking** of whether the list is still true.
- **A way to review** what your AI did.

If your current setup already answers the four questions, keep it.

## How to start

Genos has no live link to Notion. To try it with real work, use **Import tasks from CSV…** in a project's menu, which reads a Notion database export (project owner or editor). Notes can come over from a Notion export folder through **Import** in Notes.

Then open **Settings → Developer → Connected apps → Connect your AI**. Connecting needs the Core plan or above.
