<!-- Generated from genos-docs/marketing/blog/claude-task-management.md. Run npm run blog:sync; do not edit this copy directly. -->

![A project's task table in Genos with status, tags, assignee and priority](/lp/guide/en/tasks.webp)

You plan the week with Claude. It breaks the work down well, you agree on the order, and the list looks right. Then a teammate asks what is left, and the answer is somewhere in your chat.

## Why it is hard

A plan inside a conversation is hard for anyone else to see or update. You can copy it into a spreadsheet or a ticket tool, but then there are two lists, and the one in the chat stops being true as soon as someone finishes something.

What you want is for Claude to work on the same list your team works on.

## How Genos helps

Genos is a workspace with chat, tasks and notes. Claude connects to it with your own sign-in, with no API key, and can read and write your tasks, comments, notes, milestones and to-dos.

```flow
Agree on a plan with Claude
Claude writes the tasks
The team works the same list
Ask Claude what is left
```

In practice you can say:

- "What is waiting on me today?"
- "Turn this plan into tasks in the website project, with an owner and a due date."
- "This task is blocked by the design. Mark that."
- "Leave a comment saying where I stopped."

## What you get

- **One list.** Your teammates see the tasks without having been in your conversation.
- **Less copying.** Claude reads the current task and its comments when you ask, instead of what you pasted last week.
- **A visible trail.** What a connected app writes is marked in Genos, so you can tell it from what you typed.

Know this first: a connected app writes at once, within the access you chose. It does not wait for an approval inside Genos. Deleting stays off unless you tick it, and you can revoke the app at any time.

Connecting an AI app needs the Core plan or above. Genos AI, the assistant inside Genos, is a separate thing: it asks for your approval before every change.

## How to start

1. In Genos, open **Settings → Developer → Connected apps → Connect your AI**.
2. Pick **Claude Code** or **claude.ai & Desktop** and follow the steps shown.
3. Choose the team and what Claude may do, then ask: "What is waiting on me?"

Start with one project and one week. The [quick start guide](/docs/quick-start) shows each step with pictures.
