<!-- Generated from genos-docs/marketing/blog/kanban-board-for-ai-agents.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
Six lines before a card is ready
Five columns
A limit on Review
A waiting card says why
```

A kanban board works for AI agents for the same reason it works for people: everybody sees what is waiting, what is running and what is done. But a card written for a colleague is often not enough. "Fix login" is fine when the colleague can lean over and ask which login. An agent often doesn't lean over. It picks a meaning and starts.

So the board is the easy part. The cards are the work.

## Six lines before a card is ready

```text
Goal:      one sentence about the result, not the method
Check:     the test, command or page that proves it
Not:       what must stay as it is
Start:     the file, note or earlier card to read first
Blocked by: another card, or "nothing"
Stop if:   when to ask instead of deciding
```

An example, invented:

```text
Goal:      The password email link opens the form on Safari.
Check:     tests/login passes, and the link works in a Safari window.
Not:       No changes to the design or to the email text.
Start:     src/login/reset.ts, and the comment from Ana on this card.
Blocked by: nothing
Stop if:   the fix needs a new package.
```

**Check** is the line that changes the most. An agent that can test its own work repairs its own mistakes. Without it, you are the test.

**Stop if** is the line people forget. Agents are helpful, and a helpful agent that lacks something will build it. If you don't want a new package, a new table or a deleted file without being asked, say so before.

## Five columns are enough

1. **Idea.** Anybody can throw a card in here. No agent may take one.
2. **Ready.** All six lines are there and nothing blocks it.
3. **Running.** One agent, one card.
4. **Review.** The agent says it is finished. A person hasn't looked yet.
5. **Done.** A person has looked.

The border between Idea and Ready is the important one. It is where you decide that a card is good enough. If agents take cards from Idea, they start with your half thoughts.

The border between Review and Done is the second one. "The agent says it's finished" and "it's finished" are two facts. In my own task list, tasks were once closed as soon as the first pull request was merged, while a second one was still open. Nobody had lied. The rule was just wrong.

## Put the limit on Review

Kanban boards usually limit the work in progress. With people that makes sense, because half-finished work is expensive. With agents, "Running" isn't the narrow place. You are.

In a long [Hacker News discussion](https://news.ycombinator.com/item?id=48239413) about a board that runs agents in parallel, several people raised the same problem: agents produce more than anyone can check.

So count the cards in Review. If there are more than you can read today, start nothing new. It feels wasteful to let an agent stand still. It is cheaper than merging things you haven't read.

## Waiting needs a reason

Agents stop. They need an answer, a login, another card. A card that only says "blocked" is a riddle the next morning. Three things belong on it: what is missing, who can give it, and what happens after that.

This is good practice for people too. Agents only make the gap visible sooner, because there are more cards and nobody remembers them.

## Where to keep the board

Check a tool's status before you build on it, because this area moves fast. These were read on 23 December 2026:

- **[Vibe Kanban](https://github.com/BloopAI/vibe-kanban)** runs coding agents in separate workspaces with a review screen. The company behind it has shut down and the hosted service is gone, and its README says it is sunsetting. It is open source and still had a release in December. The board part needs your own server.
- **[KanBots](https://www.kanbots.dev/)** is a desktop board where each card can start an agent in its own worktree. Cards are stored locally by default. MIT license. Its last release was in May 2026.
- **GitHub Issues with a Projects board** is a general tracker, but agents can read and write issues with the `gh` command, and issues can [block each other](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-issue-dependencies). If your code is on GitHub, start here.
- **[Genos](https://genosai.dev)** is the one I build. It isn't a runner: it doesn't start coding agents. It holds the tasks, comments and notes, and Claude reads and writes them when you connect it, which needs the Core plan or above. It makes sense when people who don't write code also need the board.

For one person and one agent, a Markdown file with five headings does the job. You'll notice when it stops being enough: two agents, or a second person.

## Try it with three cards

Don't move your whole backlog. Take three cards for tomorrow, write the six lines on each, and let an agent do one. Then look at what it got wrong, and ask which line would have prevented it. After ten cards you will have your own version of the list, and it will be better than mine.
