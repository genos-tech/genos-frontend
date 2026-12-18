<!-- Generated from genos-docs/marketing/blog/claude-code-compact-vs-clear.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
Same task, context filling up → /compact with a focus
Done, or switching to unrelated work → write HANDOFF.md, then /clear
Tomorrow, or another person or machine → new session reads HANDOFF.md
```

Two hours into a session, the context bar is nearly full. You can compact, clear, or quit and start again tomorrow. The three look alike from the prompt, but they keep different things, and the difference decides whether Claude still knows _why_ you chose exponential backoff over a fixed retry.

Everything below was checked against Anthropic's Claude Code docs on 2026-12-18 and tested on Claude Code 2.1.352.

## What each one keeps

|                                                     | `/compact`                                                   | `/clear`                                   | New session (`claude`) | `claude --continue`        |
| --------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------ | ---------------------- | -------------------------- |
| The conversation                                    | Replaced by a summary                                        | Gone from context                          | Gone from context      | Whole conversation back    |
| Project-root `CLAUDE.md`                            | Re-read from disk                                            | Loaded fresh                               | Loaded fresh           | Loaded                     |
| Auto memory (`MEMORY.md`, first 200 lines or 25 KB) | Re-read from disk                                            | Loaded fresh                               | Loaded fresh           | Loaded                     |
| Plan written in plan mode                           | Re-read from disk                                            | Not documented                             | Not documented         | Back with the conversation |
| Background commands and subagents                   | Keep running                                                 | Not documented                             | Not documented         | Not documented             |
| Files on disk, git                                  | Untouched                                                    | Untouched                                  | Untouched              | Untouched                  |
| Transcript file under `~/.claude/projects/`         | Kept (the pre-compact messages were still in it in our test) | Kept; old conversation listed in `/resume` | Kept                   | Same file, appended        |

Sources: the [commands reference](https://code.claude.com/docs/en/commands), the "What survives compaction" table in [context window](https://code.claude.com/docs/en/context-window), [memory](https://code.claude.com/docs/en/memory) and [common workflows](https://code.claude.com/docs/en/common-workflows).

The docs say it plainly: `/compact` "free[s] up context by summarizing the conversation so far", while `/clear` starts "a new conversation with empty context" (aliases `/reset` and `/new`). The summary "keeps your requests and key code snippets, but detailed instructions from early in the conversation may be lost" ([how Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)).

## A two-minute test you can run

We ran this in an empty folder with one line in `CLAUDE.md` ("The project codename is HERON"), using `claude -p` and `--resume` so each step is one message:

1. Tell Claude three decisions (D1 backoff capped at 30 s, D2 Postgres and no Redis, D3 release on 2027-01-12) and ask it to reply OK.
2. Run `/compact Keep only the file names touched; drop everything else`.
3. Ask, with no tools: "List D1, D2, D3 and the project codename. Say unknown for anything not in context."
4. Ask the same in a fresh `claude -p` session in the same folder.

Result: after the compact, all three decisions and HERON were still there, even with a focus instruction asking to drop them. The summary listed every user message. In the fresh session, D1 to D3 were "unknown" and only HERON (from `CLAUDE.md`) was known.

So in a short session, compaction keeps what you _said_. What it squeezes is what Claude _found and reasoned_: tool output, the dead ends, the details behind a choice. That is the part people report losing in long sessions ([issue #17428](https://github.com/anthropics/claude-code/issues/17428), 117 reactions; [issue #27242](https://github.com/anthropics/claude-code/issues/27242), 94). Run the test on your own long session: ask for the three most important decisions and their reasons before and after `/compact`, and compare.

## When to use which

- **Same task, context filling up: `/compact` with a focus.** Tell it what matters, for example:
    - `/compact Keep every decision and its reason, the files changed, and the failing test names`
    - `/compact Keep the API shape we agreed on and the open questions; drop the debugging output`
    - `/compact Keep the step plan and which steps are done`
- **Switching to unrelated work: `/clear`.** The [costs page](https://code.claude.com/docs/en/costs) recommends it ("Clear between tasks") and notes that `/compact` reads the whole conversation, "so compacting a large context is itself a large request", while `/clear` "costs nothing".
- **Went down a wrong path: `/rewind`** (or Esc twice) drops the messages after a chosen point instead of summarizing them.
- **Tomorrow, or on another machine or for another person: a new session plus a hand-off file.** The conversation does not travel; a file does.

Rules you want in every compact go in a `# Compact instructions` section of the project `CLAUDE.md` (costs page). Check how full the context is with `/context`. Automatic compaction can be tuned with `/autocompact`, the `autoCompactWindow` setting or `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, and turned off with `autoCompactEnabled` ([settings](https://code.claude.com/docs/en/settings-reference), [model config](https://code.claude.com/docs/en/model-config)).

## A hand-off routine

Before you clear or close, have Claude write the state to a file the next session reads. A project skill makes it one command. Save this as `.claude/skills/handoff/SKILL.md` ([skills docs](https://code.claude.com/docs/en/skills)):

```markdown
---
description: Write HANDOFF.md so the next session can continue
disable-model-invocation: true
---
Overwrite HANDOFF.md in the repository root with these sections, short bullets only:

## Goal
## Done (with commit or file names)
## Decided, and why (one line each)
## Open questions
## Next step (one concrete action)

Only facts from this session. $ARGUMENTS
```

Run `/handoff`, check the file, then `/clear`. In the new session, start with "Read HANDOFF.md and continue from Next step." Keep `HANDOFF.md` out of `CLAUDE.md`: `CLAUDE.md` is for what is always true (build commands, conventions), and a hand-off goes stale in a day.

For automation, the `SessionStart` hook has a matcher for how the session began (`startup`, `resume`, `clear`, `compact`), and `PreCompact`/`PostCompact` fire around compaction ([hooks](https://code.claude.com/docs/en/hooks)). A `SessionStart` hook on `clear` can print `HANDOFF.md` into the new context, so you never forget to load it.

## Traps people report

- **Lead session compacted, team lost.** An agent team's lead forgot its teammates after a compaction ([issue #23620](https://github.com/anthropics/claude-code/issues/23620)). Write the team plan to a file the lead re-reads.
- **Unfinished to-dos dropped.** Claude stopped with work left on its list ([issue #1632](https://github.com/anthropics/claude-code/issues/1632), closed). Put the open items in the hand-off, not only in the in-session list.
- **"The data is on disk but I can't see it."** The transcript still holds the earlier messages; the gap is in getting back to them ([issue #27242](https://github.com/anthropics/claude-code/issues/27242)). `claude --resume` reopens a session; `/resume` lists the conversations `/clear` left behind.

## When the next reader is not you

`HANDOFF.md` works for one person on one machine. When a teammate, another machine or a second Claude session has to pick up the work, the hand-off needs to live somewhere all of them can read: a GitHub issue comment written with `gh`, or a task in a tracker that Claude reaches over MCP. We build [Genos](https://genosai.dev/demo-guide), where Claude writes that hand-off as a comment on the task and the next session reads it before starting. Whichever you use, the routine is the same: decisions with reasons, what is open, one next step.
