<!-- Generated from genos-docs/marketing/blog/claude-md-vs-memory-vs-skills.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
True for the whole repo → CLAUDE.md
Only some files, or only sometimes → a rule or a skill
Must happen every time → a hook
Changes every few days → none of these files
```

You told Claude Code to use pnpm. Last week you told it again. Meanwhile your CLAUDE.md has grown to 340 lines, half of them notes like "waiting for Sam on the staging database", and Claude still runs `npm`. (An imaginary case, but a familiar one.)

Claude Code has five places for instructions and knowledge, and it is easy to use one of them for everything. Here is a way to decide, one line at a time, and a short script that finds the lines that belong in none of them.

Facts about Claude Code come from Anthropic's page [How Claude remembers your project](https://code.claude.com/docs/en/memory), read on 2026-12-19. Updated on 2027-01-02 after readers' comments, with facts from the [skills](https://code.claude.com/docs/en/skills) and [permissions](https://code.claude.com/docs/en/permissions) pages.

## The five places

| Place                | Who writes it | When Claude sees it                                                                   | Good for                                                        |
| -------------------- | ------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `CLAUDE.md`          | You           | Every session                                                                         | Build and test commands, conventions, project layout            |
| `.claude/rules/*.md` | You           | Every session, or only when Claude works with files matching the `paths:` you set     | Rules for one part of the code                                  |
| Skills               | You           | Name and description every session, the rest on demand                                | Procedures with steps: how we release, how we write a migration |
| Auto memory          | Claude        | The first 200 lines or 25 KB of `MEMORY.md` at session start, other files when needed | Your corrections and preferences                                |
| Hooks                | You           | Not loaded like the others: they run as commands at fixed points                      | Things that must always, or never, happen                       |

One detail changes how to treat the first four. The docs say CLAUDE.md files and auto memory are context: "They aren't enforced configuration." A line that says "never touch `migrations/`" is a request. A `PreToolUse` hook that refuses the edit is a rule.

## Six questions for one line

Take any line in your CLAUDE.md and ask, in this order:

1. **Must it happen every time, with no exceptions?** Make it a hook.
2. **Is it a procedure with steps?** Make it a skill.
3. **Does it matter only for certain files?** Make it a rule with a path, such as `paths: ["src/api/**/*.ts"]`.
4. **Would a new teammate need it on day one?** Keep it in CLAUDE.md. Another good sign: Claude has made the same mistake twice.
5. **Is it your preference, not the team's?** Use `CLAUDE.local.md` and add it to `.gitignore`, or let auto memory hold it.
6. **Will it be wrong in a week?** It belongs in none of these files. More on that below.

The order is our reading of the docs, not an Anthropic rule.

## Why size matters

The docs' target is under 200 lines per CLAUDE.md, because longer files use more context and Claude follows them less reliably. Three details are easy to miss:

- **Imports do not make a file cheaper.** Files you pull in with `@path` load together with the CLAUDE.md that imports them.
- **`/status` warns you** when a file loaded at session start is too large. With a 200K context window, the warning starts at 40,000 characters.
- **`/context all` shows what loaded.** Run it first when Claude seems not to know something you wrote down.

If your repository already has an `AGENTS.md`, Claude reads it by default only when there is no `CLAUDE.md` or `CLAUDE.local.md` in your working directory or above it. This needs Claude Code 2.1.277 or later. To use both, put `@AGENTS.md` on a line in your `CLAUDE.md`.

## Skills take context too

A skill's body loads only when it is used. Its name and description do not wait: Claude Code lists them so Claude knows what is available. By default that listing has a budget of 1% of the context window. When it overflows, descriptions are dropped, starting with the skills you invoke least, and the names stay. A release procedure you run once a month is an early candidate to lose its description.

For a skill you always start yourself, set `disable-model-invocation: true`. Its description leaves the context, you type `/name`, and Claude no longer starts it on its own. `/doctor` estimates what the listing costs, and the Skills row in `/context` shows its size.

## What to keep out: anything that changes every few days

Next to the build commands, people add lines like these:

- a checklist for a migration that is half done
- "waiting for Sam on the staging database"
- "PR #412 is in review, do not touch `src/checkout/`"
- "2026-11-20: chose Postgres over MySQL for the JSON columns"

None of these is an instruction. Each one is _state_: true on the day somebody typed it, and probably wrong soon after. Nothing marks the line as old, it uses context in every session, and it hides the lines that matter.

Auto memory can hold ongoing work and decisions, but it lives in your home directory on one machine. A teammate cannot read it there.

## Find those lines with a short script

It only reads the file:

```bash
#!/usr/bin/env bash
# claude-md-audit.sh path/to/CLAUDE.md
f="$1"
pat='[0-9]{4}-[0-9]{2}-[0-9]{2}|\bTODO\b|\bWIP\b|^\s*[-*] \[[ xX]\]|\bPR #?[0-9]+|\b(waiting|blocked|in progress|currently|right now|this week|today)\b'
echo "lines: $(wc -l < "$f")"
echo "--- lines that look like state ---"
grep -n -i -E "$pat" "$f" || echo "(none)"
echo "--- count: $(grep -c -i -E "$pat" "$f") ---"
```

We tried it on this made-up file:

```markdown
# Shop API

## Commands
- Install: pnpm install
- Test: pnpm test
- Never use npm or yarn

## Conventions
- Validate input at the API boundary
- Money is stored in cents

## Where we are (2026-11-20)
- [x] Move the users table
- [ ] Move the orders table
- Waiting for Sam on the staging database
- PR #412 is in review, do not touch src/checkout/
- 2026-11-20: chose Postgres over MySQL for the JSON columns

## Later
- TODO: rename the job queue
```

It flags 7 of the 20 lines:

```text
lines:       20
--- lines that look like state ---
12:## Where we are (2026-11-20)
13:- [x] Move the users table
14:- [ ] Move the orders table
15:- Waiting for Sam on the staging database
16:- PR #412 is in review, do not touch src/checkout/
17:- 2026-11-20: chose Postgres over MySQL for the JSON columns
20:- TODO: rename the job queue
--- count: 7 ---
```

It matches patterns, so it can be wrong in both directions. Read each line before you move it. We tested the script on macOS and did not measure how Claude behaves before and after a cleanup.

A second pass finds another kind of line, the absolute ones:

```bash
grep -n -i -E '\b(never|always|must not)\b' CLAUDE.md
```

On the made-up file it prints one line:

```text
6:- Never use npm or yarn
```

Each hit is a candidate for a `PreToolUse` hook or a [permission deny rule](https://code.claude.com/docs/en/permissions).

Claude Code has its own check too. From version 2.1.283, `/doctor prompt-audit` asks Claude to look for outdated or conflicting instructions, and it changes nothing until you say so. The script is quicker and only looks for state; the audit reads for meaning. Use both.

## Where the state goes instead

| Option                                                       | Who can read it                            | Weak point                                               |
| ------------------------------------------------------------ | ------------------------------------------ | -------------------------------------------------------- |
| A `STATE.md` file and a `docs/decisions/` folder in the repo | Anyone with the repo                       | Two people or sessions editing one file collide          |
| GitHub issues, Linear or Jira                                | The whole team                             | Claude needs a connection, such as an MCP server or `gh` |
| A shared workspace Claude reads and writes over MCP          | The whole team and every connected session | One more tool to set up                                  |

If you work alone on one repository, the first row is enough. Stop there.

Dated decisions deserve more care than the rest, because the reason behind a choice is what a later reader needs. Give each one a short file: the context, the decision, what you ruled out, who decided and when. Michael Nygard described this in [2011](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions.html), and Microsoft's [guidance](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record) adds a rule worth copying: "Don't go back and edit accepted records." Write a new one that replaces it.

We build Genos, which is the third row: tasks, comments and notes that people and Claude share. When a Claude session reads a task, the answer says what changed since that connection last read it. Connecting Claude to Genos needs the Core plan or above. If you already live in GitHub issues or Linear, use those. The separation matters more than the tool.

## A cleanup you can do today

1. Run `/context all` and note which files load.
2. Run the script on each CLAUDE.md and read every hit.
3. Move decisions to a decisions folder, open work to your tracker, and procedures to skills.
4. After each move, delete the old line, and look in `CLAUDE.md`, your rules, skills and `MEMORY.md` (`/memory` shows it) for an older wording of it. When two instructions contradict each other, Claude may pick one arbitrarily.
5. Still over 200 lines? Find the rules that matter for one folder and give them a path.
6. Turn one "never do this" line into a hook or a deny rule.
7. Add a line at the top that says where state lives, so the next TODO goes there.

Next: [what `/compact`, `/clear` and a new session each keep](/blog/claude-code-compact-vs-clear), and [keeping tasks and decisions across Claude Code sessions](/blog/claude-code-memory).

_Written by the people who build Genos. Drafted with AI assistance and checked against the sources above._
