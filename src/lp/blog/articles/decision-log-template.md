<!-- Generated from genos-docs/marketing/blog/decision-log-template.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
Date
Decision, in one sentence
Why
Who decided
We change this when
```

A decision log is a list of what your team decided and why. Many templates for it have more columns than a small team fills in. Empty columns pile up, and people stop opening the file.

This one has five.

## The template

```text
| Date | Decision | Why | Who | We change this when |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |
```

It works as a table in a document, as a spreadsheet, or as a Markdown file.

- **Date:** the day you decided.
- **Decision:** one sentence. Somebody who wasn't there must understand it.
- **Why:** the real reason. "We ran out of time" is a good reason if it is the true one.
- **Who:** who decided. Add who was there if that helps later.
- **We change this when:** what would have to happen for you to decide again.

## Three filled-in examples

These are invented.

```text
| Date | Decision | Why | Who | We change this when |
| --- | --- | --- | --- | --- |
| 2027-02-03 | We only offer monthly billing | Yearly plans need refunds, and we can't handle them yet | Ana | Three customers ask for a yearly invoice |
| 2027-02-10 | Support answers in English only | One person does support, and speaks English | Ben | One in five requests comes in another language |
| 2027-02-17 | We stay on the old map service | Moving costs two weeks, the price rise costs less | Chris | The price rises again, or the service is switched off |
```

Look at the last column. In April somebody will say "we should really offer yearly plans". Without that column you have the February meeting again. With it you count: one customer has asked. The discussion takes a minute, and nobody loses face.

It works in the other direction too. When the third customer asks, everybody can see the decision is open again. Nobody has to be brave.

## What belongs in it

Not every choice. One question sorts them: **would it annoy us to have this discussion again?**

Yes: prices, tools, what you don't build, who may approve what, promises to customers.

No: the colour of a button, the date of the team lunch.

A small team writes perhaps one or two lines a week. If it is ten, you are logging tasks.

## Decision log or ADR?

Developers have their own form of this, the architecture decision record. Michael Nygard described it in [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) in 2011. It is a short file per decision with a title, context, decision, status and consequences. It lives in the repository, next to the code.

A simple rule:

- **Only developers will ever ask why?** Write an ADR. "We use Postgres" belongs there.
- **Could sales, support or a customer ask?** Use the decision log. "We don't store data outside the EU" belongs there.
- **Both?** One line in the log, with a link to the ADR.

You will also hear about RAID logs. They hold risks, assumptions, issues and dependencies (some use the D for decisions). That is mostly about what could go wrong or already has. A decision log is a list of what you have settled.

## How to keep it alive

A log dies because writing in it is nobody's job. Three things help:

1. **Write the line in the meeting.** Read it out loud. People correct it at once, and that is the last cheap moment to do it.
2. **Never delete a line.** When you change your mind, add a new one and write "replaced on 2027-04-12" on the old one. The history is the point.
3. **Answer questions with the link.** The third time somebody gets a link instead of an explanation, they look first.

An AI can help with the first draft: give it the notes and ask for the decisions, with the sentence each one comes from. Ask it to write "missing" when the notes don't give a reason. Reasons are what it likes to invent.

## Where to keep it

One list per team, one click from where you talk. A document, a spreadsheet and a wiki page all work. I build [Genos](https://genosai.dev), a work app where a decision can be a note next to the task or chat it came from, and Claude can write one when you ask it to (Core plan or above). If your team already looks into a shared document, use the shared document.
