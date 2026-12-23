<!-- Generated from genos-docs/marketing/blog/where-agent-tasks-live.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
Only this session: the agent's own list
Only you: TODO.md
Tasks that block each other: beads
Code already on GitHub: issues
People who don't code: a tracker
```

You close the terminal, and the next session doesn't know the plan. So you ask yourself where an agent's tasks should live. The internet has five answers and defends each of them. They solve different problems, and one question sorts them: **who has to see this task tomorrow?**

Facts about the tools come from their official pages, read on 23 December 2026.

## The short table

| Place                       | Who sees it                          | How long it lasts                              | Breaks when                         |
| --------------------------- | ------------------------------------ | ---------------------------------------------- | ----------------------------------- |
| The agent's own list        | This session, unless you share it    | Files are cleaned up after 30 days by default  | You need it next month              |
| `TODO.md` in the repository | Anyone with the code                 | As long as the file                            | Two agents edit it on two branches  |
| beads                       | Anyone with the code and the tool    | In its own database                            | Somebody without a terminal asks    |
| GitHub issues               | Anyone with access to the repository | Kept after closing, until someone deletes them | Half the team has no GitHub account |
| A task tracker over MCP     | Everyone with access to the project  | Kept after closing, until someone deletes them | Nobody keeps it true                |

And one place that isn't on the list: `CLAUDE.md`.

## Why not CLAUDE.md

Claude Code [reads it at the start of every session](https://code.claude.com/docs/en/memory), and the docs suggest staying under 200 lines. That makes it the right place for rules: how to run the tests, what never to touch. It makes it the wrong place for tasks. A task ends. If it stays in the file, you pay for it in every session, and sooner or later an agent starts work that was finished in autumn.

One line is fine: "Tasks are in GitHub issues. Read the issue before you start."

## The agent's own list

Claude Code has a [task list](https://code.claude.com/docs/en/interactive-mode#task-list) of its own. Two things surprise people.

First, on newer models the tools for it are [off by default](https://code.claude.com/docs/en/tools-reference#task-tool-availability) in ordinary sessions, because those models keep track without a written list. You can switch them on with `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`.

Second, it can be shared. Lists are files under `~/.claude/tasks/`, and if you set `CLAUDE_CODE_TASK_LIST_ID`, several sessions use the same one. They stay on your computer, though, and old ones are cleaned up after 30 days unless you change that.

**Use it for** the steps inside one job. Don't use it as your backlog.

## TODO.md

Nothing to install, readable by every agent and every person with the code, and Git keeps the history. For one person with one agent, this is hard to beat.

It breaks with the second agent. Each branch has its own copy, so both agents see "open", and both start. You can keep the file outside the branches, or you can take the hint.

**Use it for** a project that is only yours.

## beads

[beads](https://github.com/gastownhall/beads) is an issue tracker made for agents. Its best idea is the command `bd ready`, which lists only the tasks that nothing blocks. An agent that starts there won't pick a blocked one.

If you read about it a year ago, read again. The data now lives in a Dolt database, which is SQL with version history, and the JSONL file is [only an export](https://github.com/gastownhall/beads/blob/main/docs/core-concepts/sync-concepts.md). It syncs through your Git remote. That solves real problems, and it is also one more thing to understand. In January 2026 one user [swapped beads for a small tool of their own that keeps plain files](https://news.ycombinator.com/item?id=46487580), because beads had grown slow and frustrating.

**Use it for** many small tasks with many dependencies, and a team that lives in the terminal.

## GitHub issues

If your code is on GitHub, this is the default, and it's better than its reputation. Issues can be [blocked by other issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-issue-dependencies), and the `gh` command can set that:

```bash
gh issue edit 123 --add-blocked-by 200
```

An agent with `gh` needs nothing else. One detail to know: in GitHub's own MCP server the tools for dependencies are still behind an experimental switch, so the command is the safer way.

**Use it for** everything that is about code, if everybody involved has an account.

## A task tracker

Jira, Linear, Asana, Trello, ClickUp, Notion and Plane all have official MCP servers that can create and update items. So the tracker your team already has can probably be your agent's list as well. Try that before you add something new.

I build one in this group, [Genos](https://genosai.dev). Tasks, comments and notes are in one place, so an agent that opens a task also gets its latest comments, and can open its notes. Connecting Claude needs the Core plan or above. If your team is happy in Linear, stay in Linear.

**Use it for** work that people without a terminal ask about.

## What matters more than the place

1. **One list.** Two half-true lists are worse than one ugly one.
2. **The task says how to check it.** "Done" without a test means "the agent stopped".
3. **The agent writes back.** What it did, what is left, what it decided. Otherwise the next session starts from zero in any tool.
4. **Somebody closes things.** Old open tasks are instructions, and agents follow instructions.

If you are unsure, start with the simplest place that everyone who needs to can see. Moving twenty tasks later is not a big job, and agents are good at that part.
