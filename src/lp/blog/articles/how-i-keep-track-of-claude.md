<!-- Generated from genos-docs/marketing/blog/how-i-keep-track-of-claude.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
One request, in my own words
A task and a decision note
Claude builds, reviews find holes
The reason stays when the chat is gone
```

Until May 2026 I wrote my app by hand. I was slow, but I always knew what I had done, because I had done it.

Then I started using Claude, and I was lost almost at once. The code was fine. I just couldn't say what Claude had been doing, why it had done it, or what was left.

The app I was building is Genos, a workspace for tasks, notes and chat. So I started using it to manage its own development. The first task is from 4 May 2026. The first commit credited to Claude is from 16 May.

Here is what that looks like, with the real records, including the parts that went wrong.

## The numbers, and what they don't mean

Counted on 27 December 2026, in the project where Genos is built:

- **3,789** tasks, of which **3,536** are closed
- **15,272** comments on them, automatic ones included
- **587** notes titled "Decision: ..."
- **5,434** merged pull requests

Claude wrote most of these tasks and notes, on my word. So this is not a measure of how hard I work, or of how good the app is. It is a measure of how much there is to forget.

In October we created 151 tasks. In November it was 1,793. Nobody remembers 1,793 things.

## One request, from start to end

On 27 December I typed this:

> huddle needs core+ plan. (caller must have core+ tier, receiver can be free)

A huddle is a call inside a chat, and Core is our first paid plan. I wanted only paying members to start a call, and anybody to join one. This is what was on record by the end of the day:

1. **Tasks** for the server and for the web app, with my sentence copied into the first one, so nobody has to guess what I asked for.
2. **A decision note:** what I decided, on which date, and a separate list of the choices Claude had made for me and I had not seen yet.
3. **What the reviews found.** The first version had two ways around the rule. In one, a free member could call back within 60 seconds of a normal hang-up. Claude had added that on purpose, to help people return after a server restart. Both were closed before release.
4. **A question to me** listing five of Claude's choices. I answered "ok", and the task was closed with that answer on it.

The code was live the same day. In three months I will not remember the 60 seconds. The note will.

## Every rule I have is there because something failed

I did not design this way of working. I complained, and each complaint became a rule that Claude reads when it starts.

**14 November.** A task said "open" while work under it was running. _Now: a parent's status follows its sub-tasks._

**22 November.** A task turned "pending" and I could not see why. _Now: every status change gets a comment with the reason._

**22 November.** Nine new tasks were filed loose, linked to nothing. _Now: a new task gets a parent, and links to what blocks it._

**11 December.** Tasks sat waiting with a one-line reason, and I kept asking about them. _Now: a waiting task says why, who must act, what they do, when, and what happens next._

The last one helped me most. "Waiting for review" tells you nothing two weeks later. "Ken looks at these two screenshots by Friday, then Claude merges" does.

## What it still does not solve

Claude creates tasks and milestones faster than I can keep them in order. Every so often I have to ask it to tidy up: join duplicates, close what is done, group what belongs together. If I don't ask, the record slowly turns into the mess it was meant to prevent.

A written record can also be wrong. Claude can mark something done that isn't. I still look at screens and read the reasons, and the choices about money and about how the product behaves are mine.

## Try it with the tools you have

You don't need my app for this. A tracker that Claude can write to is enough. Even one Markdown file in the repository works for a small project. Put these lines in your `CLAUDE.md`:

```text
- Before you start, find the task for
  this work, or create one. Copy my
  request into it word for word.
- When I decide something, write down
  what, why and the date. List
  separately what you decided for me.
- When you change a status, say why.
- When you stop before the work is
  done, write: why it waits, who must
  act, what they do, when, and what
  happens next.
- Before you say something is done,
  read what changed on the task since
  you last looked.
```

Start with the second rule. Code shows you what changed. It rarely shows you why.

## Where Genos comes in

I use [Genos](https://genosai.dev) for this because Claude and I read and write the same tasks and notes, and I can follow the links between tasks, milestones and decisions. It works next to the tools you already have. Connecting Claude needs the Core plan, and for new accounts the first 30 days are free, without a card.

_Claude drafted this article from the project's records, and I checked it._
