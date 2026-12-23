<!-- Generated from genos-docs/marketing/blog/several-claude-code-sessions-worktrees.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
One task per session, written down first
One worktree per session
Tell the others what landed
Keep the record where people can read it
```

Two Claude Code sessions are easy to start and easy to regret. Both edit `app.py`. Or each is fine until you run both dev servers, and the second one dies with "Address already in use". Or they finish an hour apart, and the second reverts a decision the first one made, because it never knew.

Git worktrees fix the first problem. They are often presented as the answer to all three. Here is what a worktree gives you, what it does not, a small test you can repeat, and a brief to paste into each session.

Facts about Claude Code come from Anthropic's pages, read on 2026-12-23: [worktrees](https://code.claude.com/docs/en/worktrees), [messages between sessions](https://code.claude.com/docs/en/cross-session-messaging), [agent teams](https://code.claude.com/docs/en/agent-teams) and [memory](https://code.claude.com/docs/en/memory).

## What a worktree is

The docs call it "a separate working directory with its own files and branch". It shares the repository history and the remote with your main checkout.

`claude --worktree feature-auth` creates one in `.claude/worktrees/feature-auth/`, on a new branch named `worktree-feature-auth`, and starts a session there. Run it again with another name in a second terminal, and you have a second isolated session.

One surprise: a new worktree starts from the remote's default branch, not from what you have locally. Commits you have not pushed are not in it. Set `worktree.baseRef` to `"head"` in your settings to start from your local `HEAD` instead.

## A test you can repeat in a minute

We ran this with plain `git` 2.43.0 on Linux, in a throwaway repository with a tracked `app.txt` and an ignored `.env` and `dev.sqlite`. It shows what git does. It does not test what Claude Code adds on top.

| What we did                                                              | What happened                                                         | What it means                                            |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------- |
| Added a different line to `app.txt` in each of two worktrees             | Each file had only its own line, and the main checkout did not change | File edits are isolated                                  |
| Checked out the same branch in a third worktree                          | `fatal: 'task-a' is already used by worktree at ...`                  | Two sessions cannot share a branch by accident           |
| Listed the files in a new worktree                                       | No `.env`, no `dev.sqlite`                                            | Ignored files do not come along                          |
| Committed in one worktree, then ran `git log --all` in the main checkout | The commit was there at once, with no push                            | History is shared, but nothing tells the other _session_ |
| Started a web server on the same port in both                            | `OSError: [Errno 98] Address already in use`                          | Ports are not isolated                                   |

So a worktree does nothing about two of the three problems at the top.

## What else is shared

- **Permission approvals.** "Yes, and don't ask again" in a worktree is saved to the main checkout's `.claude/settings.local.json`, and it stays after the worktree is gone. On Windows the rule stays with the worktree.
- **Auto memory.** All worktrees of one repository share it.
- **Not shared: `CLAUDE.local.md`.** If git ignores it, it exists only in the worktree where you made it.

Claude Code also blocks edits aimed at the main checkout while a session is isolated. The docs say plainly that a command can still write there, for example with `cp` or a shell redirect. It protects you from the usual accidents, not from every command.

## Fix what a worktree does not

**Give each session its own port.** This line makes a stable port from the folder name:

```bash
export PORT=$(( 3000 + $(printf %s "$(basename "$PWD")" | cksum | cut -d' ' -f1) % 100 ))
```

In folders named `wt-a` and `wt-b` it gave us 3013 and 3002. There are only 100 slots, so two names can collide. For more than a few sessions, write the port into each brief. Do the same for test databases: one name per task, not a shared `test`.

**Copy the ignored files you need.** Put a `.worktreeinclude` file in the project root, in `.gitignore` syntax. Files that match it and are ignored by git are copied into worktrees Claude Code creates. For one you made with `git worktree add`, copy them yourself.

**Clean up on purpose.** When you leave a session, Claude Code checks for changed files and new commits. Ignored files do not count, so copy out what you need first. And if you delete a worktree with `git worktree remove` and use its name again later, Claude Code overwrites the old `worktree-<name>` branch without looking for unmerged commits. Merge or push first.

## Split the work before you start

- **One task per session, written first.** Two sentences of goal, what "done" means, and which folders it may touch.
- **One branch per task**, with the task's name in it. `git branch` then shows who is doing what.
- **A stop rule.** "If you need a change outside these folders, stop and say what you need" is cheaper than a merge conflict.

This is how two people would share a codebase. Treat the sessions as colleagues who forgot yesterday.

## Tell the others what landed

Claude Code has two ways to do this.

**Messages between sessions** need version 2.1.224 or later on macOS and Linux, and 2.1.234 or later on Windows. A message is "a piece of text one Claude writes to another, never the sender's conversation history or files." It cannot approve anything for the other session, and commands inside it do not run. Watch out for two sessions that keep answering each other slowly: they can exchange thousands of messages without asking you.

**Agent teams** are experimental and off by default. You turn them on with `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. A lead and its teammates share a task list, kept in `~/.claude/tasks/{team-name}/`. A session has exactly one team, and you cannot share a team across sessions. The page does not say that teammates get their own worktrees, and it warns that two teammates editing the same file overwrite each other.

Both are useful while the sessions run. Neither is a record that your teammate, or you next week, can open and read.

## Where the record lives

| Where                                               | Who can read it                            | Weak point                                                                           |
| --------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| A `COORDINATION.md` file                            | Anyone with the repo                       | Every worktree has its own copy until you merge. Keep one copy outside the worktrees |
| GitHub issues, Linear or Jira                       | The whole team                             | Claude needs a connection, such as an MCP server or `gh`                             |
| A shared workspace Claude reads and writes over MCP | The whole team and every connected session | One more tool to set up                                                              |

If you work alone on one repository, the first row is enough.

We build Genos, which is the third row. We give each session one task. It reads the task and its comments first, and writes a comment when it finishes or stops. When a session reads a task, the answer says what changed since that connection last read it, and can list other AI sessions that were on it in the last 30 minutes. Claude Code windows on one sign-in count as one session, so they are not listed to each other: that is why each gets its own task. The list is a hint, not a lock, so when in doubt we ask the person. Connecting Claude to Genos needs the Core plan or above. If your tasks already live in GitHub issues or Linear, use those. The habit matters more than the tool.

## A brief to paste into each session

```text
Task: <one sentence> (<link to the issue or task>)
Done means: <the test or behaviour that proves it>
Work only in: <folders>. If you need a change elsewhere, stop and say what and why.
Branch: <name>. Worktree: <folder>. Port: <number>. Test database: <name>.
Before you start: read the task and its comments.
While you work: when you decide something, write it on the task with the reason.
When you stop, finished or not: write what is done, what is not,
and what the next session must know. Do not close the task yourself.
```

## How many is too many?

We have no number for you. It depends on how cleanly the work splits and how much you can review. A useful test: say in one sentence what each session is doing right now. If you cannot, you have one too many.

We did not test Claude Code's own `--worktree`, messages or agent teams for this post. What we say about them comes from the docs, and some of it depends on your version.

Next: [two AI agents on one task](/blog/two-ai-agents-one-task), and [where each Claude Code instruction goes](/blog/claude-md-vs-memory-vs-skills).

_Written by the people who build Genos. Drafted with AI assistance and checked against the sources above._
