<!-- Generated from genos-docs/marketing/blog/let-your-ai-ask-you-a-question.md. Run npm run blog:sync; do not edit this copy directly. -->

![The Inbox Requests tab: a question with the recommended choice as a filled button, a question with a text box, and an answered question with where it was answered](/lp/guide/en/blog-agent-questions.webp)

```flow
Your AI asks on a task
A card waits in your Inbox
Answer there or anywhere else
One record, the AI reads it
```

You hand Claude a task: "Pick a launch date for the beta." Halfway through it needs a decision. Two dates look possible, and it should not guess. So it either stops and waits in a window you closed an hour ago, or it picks one and hopes.

## Why it is hard

An AI app can ask you in its own chat, but that is the one place you may not be looking. If it asks in a task comment instead, you only see it when you open the task. And once you answer, the answer lives wherever you typed it: the AI knows it, the team does not.

## How Genos helps

A connected AI app, such as Claude, can post a question as a comment on the task. It writes the question, up to six short choices, what it would pick and why, who decides and an answer-by date. The comment mentions the person who decides, the task's assignee unless the AI names someone else, so it reads like any other comment.

That person also gets a **Question** card in the **Inbox**, on the **Requests** tab. The choice the AI recommends is the filled button with a star; the others sit beside it as outlines. One tap answers. When the AI gave no choices, the card has a short text box and **Send answer**.

You do not have to answer there. You can reply with a comment on the task, or tell your AI app in its own window or in the terminal: it records your answer in Genos and notes where you gave it. Whichever way it comes, the card closes and the question is answered for everyone.

For 14 days the answered question stays in the Requests tab as one quiet line: the question, your answer, where you gave it and when. Your AI sees it too: when it reads the task, the answer is there, along with what else changed since it last looked.

Waiting questions count in the number on the Inbox icon and on the Requests tab, and a tooltip says how many of that number are questions.

Answering is optional. A question you ignore changes nothing: the task's status is never touched, and nothing is blocked.

## What you get

- **Answer where you already are.** A tap in the Inbox, a reply, or a sentence to your AI.
- **One record.** The question and the answer stay on the task, with where and when.
- **An AI that does not guess.** It asks, and it reads the answer.

## How to start

1. Connect your AI app in **Settings → Developer** (Core plan or above). [Connect Claude without an API key](/blog/connect-claude-without-an-api-key) shows how.
2. Ask it to work on a task, and to ask you when a choice is yours.
3. Open **Inbox → Requests** and tap an option, or answer in your AI app.

To see what your AI wrote afterwards, read [See what your AI wrote](/blog/see-what-your-ai-wrote). When two AI sessions share a task, see [Two AI agents on one task](/blog/two-ai-agents-one-task). For the other direction, where Genos AI asks you before it changes something, see [Genos AI asks before it changes anything](/blog/ai-should-ask-before-it-acts).
