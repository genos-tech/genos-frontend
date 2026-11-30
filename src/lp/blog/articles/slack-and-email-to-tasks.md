<!-- Generated from genos-docs/marketing/blog/slack-and-email-to-tasks.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
Point Claude at the thread or mail
Ask for a task with a link back
Check the owner and date
Follow it in Genos
```

Someone asks for something at the end of a long thread, or in an email you read on your phone. You mean to do it. Two weeks later they ask how it is going.

## Why it is hard

The request sits in a place built for conversation. It has no owner, no date and no status. Copying it into a list is one small chore, and small chores are the ones that get skipped.

## How Genos helps

Claude can connect to Slack and Gmail through its own connectors, and to Genos separately. With both in place, say what you want:

- "Read this thread and make a Genos task for what I agreed to, due Friday, with a link back."
- "Find the mail from the client about the invoice and add a to-do for me."
- "Which of these requests do I not have a task for yet?"

The task can carry the link to the original, so the full conversation is one click away. If Claude does not include the Slack link, copy it from the message and ask it to add it.

## What you get

- **An owner and a date** for something that had neither.
- **The source attached**, so nobody argues about what was asked.
- **One list of follow-ups**, whichever tool the request came from.

It happens when you ask. A later reply in Slack or mail does not update the task, and finishing the task does not tell the thread.

**Mind who can see it.** A private message summarized into a team project is visible to the people in that project. For anything sensitive, use a private project, a note in **My Notes** or your own to-do list.

Claude summarizes, and a summary can be wrong. Read the task before you rely on it.

No connector? Paste the text and the link into Claude, or into Genos yourself.

## How to start

1. Add the Slack or Gmail connector in Claude. Company accounts may need an admin to allow it.
2. Connect Genos under **Settings → Developer → Connected apps** (Core plan or above).
3. Try it on one request you are afraid of forgetting.
