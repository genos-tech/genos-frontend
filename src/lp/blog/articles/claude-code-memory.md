<!-- Generated from genos-docs/marketing/blog/claude-code-memory.md. Run npm run blog:sync; do not edit this copy directly. -->

![A note in Genos listing this week's priorities and what was deliberately deferred](/lp/guide/en/note.webp)

Yesterday you and Claude Code settled how the retry logic should work, and why the obvious approach was wrong. Today you open a new session and explain it again.

## Why it is hard

A new session starts with a fresh context. `CLAUDE.md` and Claude Code's own memory files help a lot with how you like to work and how the repository is laid out.

They are less suited to the moving parts: which task is half done, what was decided on Tuesday, what a teammate needs to know before picking it up. That information changes daily, and your team needs it too.

## How Genos helps

Keep the moving parts in tasks and notes that both you and Claude Code can read. The Genos plugin connects Claude Code and gives it working habits: start from the task, record decisions as notes, comment on progress.

```flow
Name the task
Claude reads it and its comments
Work and record decisions
Hand off with a comment
```

- `/genos:setup` checks the connection. If you say yes, it saves the Genos rules to your memory file.
- `/genos:catchup` shows what needs you today.
- `/genos:record-decision` saves a choice as a note titled "Decision: …".
- `/genos:handoff` writes what is done and what is open, so the next session or person can continue.

The skills ask before writing anything that touches other people.

## What you get

- **A shorter first message.** "Continue the retry task" is enough when the history is on the task.
- **The reason, not only the code.** A decision note keeps why you chose it.
- **Memory your team shares**, on any machine, instead of files on yours alone.

The rules are guidance that Claude follows, not a lock, so glance at what it recorded. This does not replace `CLAUDE.md`: keep your build commands and conventions there.

Connected apps need the Core plan or above.

## How to start

1. Open **Settings → Developer → Connected apps → Connect your AI** and choose **Claude Code**.
2. Run the two commands shown, then `/mcp` to sign in.
3. Run `/genos:setup`, start a new session, and ask it to pick up one real task.
