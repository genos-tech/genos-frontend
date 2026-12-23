<!-- Generated from genos-docs/marketing/blog/claude-for-project-management.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
One project in Claude
Three files
Five lines of instructions
Three prompts for the week
```

Claude can't manage your project. It can take over a large part of the work around it: reading, comparing, finding what is late, writing the first draft of the update. That is the part that often gets done on Friday afternoon, tired.

This setup takes about 20 minutes. It starts with files, so you can try it on any plan. Facts about Claude come from Anthropic's help pages, read on 23 December 2026.

## What to hand over, and what not

| Hand over                        | Keep                             |
| -------------------------------- | -------------------------------- |
| Find what is late or waiting     | Decide what gets dropped         |
| Compare two documents            | Tell the customer                |
| First draft of the weekly update | The sentence everybody will read |
| Questions before a meeting       | The meeting                      |
| Turn notes into tasks            | Say yes to a date                |

The right column has something in common. Each line is a promise, and a promise needs a person.

## Step 1: one project in Claude

Make one [Claude project](https://support.claude.com/en/articles/9517075-what-are-projects) for each real project. It keeps its own files, instructions and chats. Free accounts can have five.

Two things to know. A new chat doesn't start with the text of your other chats. The project's files carry over, and memory too when it is on. So important things belong in a file. And there are two kinds now: the new version, in beta, can't be shared with colleagues. If you want to share it on a Team plan, use a classic project.

## Step 2: three files

1. **plan.md**: the goal, the end date, and the list of tasks with a name, a date and what each one waits for. An export from your task tool is fine.
2. **decisions.md**: what was decided, when, why, by whom.
3. **people.md**: who is involved, what they do, and what they need to hear.

The second one is the one that makes the answers good. Without it Claude knows what you're doing and not why, and will suggest things you turned down in March.

## Step 3: five lines of instructions

```text
You help me run this project. You don't decide and you don't promise.
Base every statement on the files. Name the file.
If you find nothing about something, write "no news found". Don't smooth it over.
If two sources disagree, show me both. Don't pick one.
Short answers. Dates as 2027-02-14.
```

The third line comes from [Anthropic's own example](https://academy.claude.com/use-cases/generate-project-status-reports) for status reports, in other words. Gaps are the most useful thing in a report, and the first thing a friendly text hides.

## Step 4: three prompts for the week

**Monday, ten minutes:**

```text
Here is the current task list.
1. What is late, and since when?
2. What can't start, and what is it waiting for?
3. Which three questions should I ask this week, and whom?
```

**Before a meeting:**

```text
Meeting about <topic> with <names>. From the files:
what did we decide last time, what is still open,
and what do these people probably want to know? Half a page.
```

**Friday:**

```text
Compare this week's list with last week's.
Write an update for <reader>, five sentences at most.
First what changed for them. Then what we need from them.
Then a list, only for me: what I left out, and why you think it matters.
```

The last line is worth more than the update.

## Step 5, only if you want it: connect your tools

Copying a list each Monday is fine for a month. After that you can let Claude read it directly, with a [connector](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities) for Jira, Notion, Slack and others (for Slack, Anthropic's docs say you need a Team or Enterprise plan). Claude sees what you can see there.

Start with reading. If you allow writing, decide how you want to be asked. In "Auto" mode, tools set to "Needs approval" [can run without asking you](https://support.claude.com/en/articles/13345190-get-started-with-claude-cowork). If you want to approve each change yourself, use Manual, and don't set a tool that changes things to "Always allow".

I build [Genos](https://genosai.dev), a work app that keeps tasks, notes and chat in one place, so there's one connection instead of three (it needs the Core plan or above). If your team is settled in other tools, connect those.

## What goes wrong

- **The list isn't true.** Claude reads "in progress" and believes it. If nobody has touched a task for a month, the report will still sound confident.
- **Everything looks equally important.** It can't hear the tone in the customer's voice. You can.
- **You stop reading.** The update is good four times, and the fifth has a wrong date in it. Read every sentence that goes to somebody outside.

Try it for two weeks with one project. If you haven't used the Monday answer to do something different at least once, stop. Then your project is small enough for your head, and that is good news.
