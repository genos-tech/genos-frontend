---
id: genos-ai
title: Genos AI: ask, act, and stay ahead
settings: [spotlight, spotlight.provider, spotlight.effort, spotlight.model, spotlight.aiAnswers, spotlight.webSearch, spotlight.contentLength, spotlight.sharedAnswers, spotlight.noteActivity, spotlight.scheduleMode, spotlight.scheduleEffort, spotlight.scheduleDeliver, spotlight.scheduleMessage, spotlight.scheduleDashboardKind, spotlight.scheduleDashboardPeriod, spotlight.scheduleDashboardFocus, spotlight.scheduleDashboardSource, spotlight.scheduleDashboardSaveTo, spotlight.scheduleRunRightAway]
---

## Where you ask Genos

Genos is the AI in your workspace. You can ask it from three places:

- **Spotlight**, the quick-ask box. Press Cmd-K (Ctrl-K on Windows and Linux) anywhere. Type a few words to search, or write a question and press Enter to ask Genos.
- **The Genos page.** Click Genos in the left sidebar. The page has the same box, a few "Try asking" starter questions, and your Ask history beside the conversation.
- **On the thing itself.** A thread and a note each have an Ask button in their header. It shows a summary first, and then you can ask follow-up questions about that one thread or note. A task or milestone has "Ask Genos about this task" (or milestone) in its ... menu, and that conversation stays with the task. A chat message has "Ask Genos about this message", and you can also select text and choose "Ask Genos about the selected text". Calendar events, projects ("Ask Genos about progress") and sprints have their own Ask entries too.

Genos reads only what you can open yourself: your chats, tasks, notes and to-dos. It cannot see a teammate's private notes or a chat you are not in.

## Asking well

- Type @ to pick a person or a mention group, and # to pick a task, project, note or chat. This tells Genos exactly what you mean.
- Answers link to their sources. Click a link to open the source and check it.
- Under an answer you can Copy answer, Save as note (it goes to My Notes), or Save as task. You can also rate the answer with Good answer or Needs work.
- If you close Spotlight, a thread window or a note window while an answer is still being written, Genos keeps working. When it finishes you get a "Your AI answer is ready" notification. You can turn this off under AI answer ready in Settings > Notifications.

## What Genos can do on your plan

What Genos can do depends on your plan:

- **Free:** Genos answers, searches and summarizes. It cannot create or change anything. If you ask it to make a task or a note, it writes the full text for you to paste.
- **Core:** Genos can also make one change at a time, for example create or update a task, write or edit a note, add a comment, add a to-do, send or edit a chat message, delete one of your own messages, or manage a calendar event once Google Calendar is connected. In chat it writes only where everyone is in your team, it edits or deletes only your own messages, and every message it writes is marked "AI". It can search the web, and it can look back through your past Genos conversations.
- **Pro and Max:** Genos can also make larger changes in one step. For example, it can create a milestone with all of its tasks, update many tasks at once, or set task dependencies. It can also read GitHub pull requests once GitHub is connected.

## Nothing changes without your approval

- Before every change, Genos shows a card titled "Approval required" with exactly what it will create or change. Click Approve or Reject. You have 7 days to answer. After that the card is gone, nothing is changed, and the conversation says the ask expired.
- For many changes you can click Edit and fix a title, a date or a sentence before you approve.
- A card marked "Can't be undone" tells you before you approve that this change cannot be reversed.
- After you approve, many changes show an Undo button. Undo puts back what that one change did. It works for up to 7 days, as long as nothing has changed the item since then. Undo cannot take back notifications, messages or emails that were already sent.

## Skills

A skill is a note of written steps with a name. In the box, type / at the start of your question to pick a skill and run it. A skill is either "Read only" or "Read and propose changes". If it proposes a change, the change still waits for your approval. You write and share skills in Settings > Genos > Skills. Skills are there only when your Genos has them turned on.

You can pick and run your own skills and the ones you have installed, and nothing else. In Settings > Genos > Skills there are four lists: **My skills** are the ones you wrote, **Team skills** are the ones teammates share with the team, **Installed** are the ones you installed, and the **Genos Hub** holds every public skill. The first time you make a skill of yours public, it gets a short review before it is listed there; While it waits, people you already shared it with can still use it; if you have not shared it, only you can. To use a teammate's skill or a public one, open it in Team skills or the Genos Hub and click **Install**. Uninstall takes it out of your lists again. A few general skills (unread-summary, comments-waiting-on-me, triage, wrapup and weekly-review) are installed for you from the start, and you can uninstall them too. If you run a skill you have not installed, Genos says where to install it. The / list and the schedule's skill list end with **Find more skills in the Genos Hub**.

A copy of a public skill someone else wrote keeps that origin, and so does a copy of the copy. The first time you run it, Genos shows you the whole text and asks you to confirm. After that it runs as your own skill. A teammate who runs your shared copy is asked once for each version. While public skills are turned off, such a copy cannot be run.

## Scheduled reports by Genos AI, and dashboard pages

A schedule (Settings > Genos > Schedules, Core and above) prepares a report at times you choose. Most reports are plain: built from your data, with no AI and no credits.

**Scheduled message.** One job is not a report: **Scheduled message** sends a message you wrote to a chat, as you, at the time you pick. No AI is used and no credits are spent.

- Write the message in the same editor as the chat page, with formatting, @ mentions and # links. Images and files cannot be added, and a very long message is refused.
- Pick a group chat (public ones too) or a project chat you are a member of. Direct messages cannot be picked, and the message never goes to your Inbox.
- When it runs, the message appears in the chat from you, like one you sent yourself: mentioned members of the chat are notified, and others in the chat see it as unread. A mentioned person who is no longer in the chat is not notified.
- Genos checks the chat again before every run. If you have left it, or it is archived, nothing is sent; after 3 failed runs the schedule pauses. A run more than 3 hours late is skipped.
- **Run now** sends the message to the chat at once, every time you press it.
- A connected AI app (Claude, ChatGPT) cannot create, change or run a scheduled message. It can only list, pause or delete one.

**Run right away.** When you make a new schedule that runs **One time only**, you can choose **Run right away** instead of a date and time, then click **Run now**. The report goes to your Inbox or the chosen chat at once. If the run fails, no schedule is saved and the form keeps what you typed. A finished one stays in your list, and its name cannot be used again until you delete it.

**Slow reports run in the background.** A report that can take a while (Run a skill, a dashboard page, or a report with AI) does not keep you waiting, for Run now and Run right away alike. Genos says **Started**, the button shows **Running…**, and the report arrives when it is done. If such a run fails, the schedule stays in your list and shows what went wrong. A new Run right away with the same name replaces one that never made a report. A run that was cut off can be started again after about a minute.

**Scheduled job by Genos AI.** Six reports have a **Mode** choice, plain or Scheduled job by Genos AI: What to do today, What is left from last week, Project updates, Milestone updates, Team activity and Dashboard page. Plain is the default. Group chat catch-up and What you did cannot use AI. Run a skill always uses AI, and so does a dashboard page made by a skill, so neither has a Mode choice.

- In What to do today, AI adds one short sentence under a task when its comments explain where it stands. In the other reports, AI adds a short summary (2 to 4 sentences) at the top, written from what the report already lists.
- **AI effort** (Low, Medium or High) appears only when AI is on. The form shows an estimate of the credits one run uses, and each report shows the real figure. Run a skill and a dashboard made by a skill have no estimate. If your plan does not allow the level a saved schedule asks for, the form says which level your plan runs it at.
- AI uses your AI credits. When you have none left, AI cannot be turned on, and a schedule that already has AI on still sends its report, without the AI part. If your Genos has AI reports turned off, the report also arrives without the AI part.

**AI reports in shared chats.** Turning AI on does not widen or narrow who may receive a report: a report goes only to the chats that would take its plain version. The post in the chat includes the AI sentences, but never what the run cost. The cost is shown only to you, in your Inbox. No notification is sent for the post. A scheduled skill is different: it runs on your own skills and data, so it can only be posted in a chat that only you are in.

**Dashboard page.** This report keeps one dashboard page up to date, mostly as pictures. Each kind has its own layout:

- **A milestone:** how much is done, whether it looks likely to finish on time, what is overdue, blocked or without an owner, what is left by due date, and who holds the open work.
- **A project:** its headline numbers, a progress bar for each milestone, the status of the work, the pace of closing and adding tasks, who holds the open work and what needs attention.
- **My progress:** how many tasks you closed compared with the period before, what needs you, and what is next by due date.

With This quarter or Last quarter, a project or My progress becomes a look back, for a self-review or a team retro: the milestones that were finished, the large tasks (effort High or Extensive), what was closed each week, and what was due and is not finished. My progress also shows your share of each milestone and, when you worked in more than one, the numbers by project. The project page names no person. This quarter is compared with the same days of the quarter before. A finished task counts once, for its assignee, on the day it was last closed.

"On track", "Tight" or "At risk" is worked out from what was closed in the last 14 days and assumes no new tasks. With too little to go on, the page says nothing. The page's own words are in your app language. A page made by a skill shows the blocks that suit that skill. Choose:

- **Dashboard of:** one milestone, one project, or My progress.
- **Period:** Last week, Last month (the default), Last 3 months, Last year, This quarter or Last quarter. This is how far back the numbers go, not how often the schedule runs. A quarter is a calendar quarter in your time zone: January to March, April to June, July to September or October to December. A schedule runs on its own at most once a day (Run now is extra).
- **Focus:** optional, a few words on what the page should look at.

**Links.** The names on the page (the project or milestone in the title, and the tasks it lists) are links: click one to open it in Genos. A page made by a skill can link the tasks, milestones, projects and notes that its run read. Genos writes every link itself, and only to things the page's readers can open. A page you or an AI app saved by hand has no such links.

**Working with the page.** In Genos you can open a "+N more" line to see the rest, sort the due-date list by due date, status or owner, filter the lists by status or person, click a column heading to sort a table, hover or tap a chart to read its numbers, and fold a section by its heading. Nothing you change there is saved. A page made before this gets these at its next run.

The first run saves the page as one HTML page in your notes, and each run after replaces it with the new numbers. Dashboards need a plan that has HTML pages (Core and above). Each run counts toward your plan's HTML page saves per hour (30 on Core, 60 on Pro and above). You can keep up to 10 dashboard schedules.

- **Who can read it.** The page names only tasks that everyone who can read the note may open. A project or milestone dashboard is refused when someone who can read the note is not on that project, and the message names nobody. My progress counts only the projects all of its readers are on, and, when others can read the page, says so on the page.
- **AI summary.** With AI on, the page also gets one short summary. If nothing the page shows has changed since the last AI run (the numbers, the lists and the focus, within 8 days), Genos reuses that summary and spends no credits. If your Genos has AI dashboard summaries turned off, the page is plain. If you have no credits left, the page is plain unless an unchanged summary from the last 8 days can be reused.
- **In your Inbox.** A dashboard run files only the page's name and a **Dashboard page** link. The numbers and lists are on the page. The item still shows what the run cost in AI credits, or why it used none. A run that could not save a page says why.
- **In a chat.** A dashboard schedule that posts to a chat sends a short notice with the title, one line and a link to the page, not the full report. Every person who reads the chat must be able to open the page. If not, the run fails and posts nothing.
- **Where to find them.** Task Stats has a **Custom dashboards by AI** tab. It lists the dashboards your schedules keep up to date (Yours) and dashboards teammates share with you (Shared with you). Only pages you can already open are listed. From there you can open the page, click **Run now**, or add a **New dashboard**, which opens the same schedule form.
- **Save to.** The page can be saved in My notes, one of your own folders or a team folder. Each choice says who can open it. After the first run, the place cannot be changed in the schedule. To move the page, move the note.
- **A page made by a skill.** Choose **Made by**, then **A skill I choose**, pick the skill, and fill in **What to give it** if it needs to be told what to cover, such as a project. The list shows only skills with the `dashboard` tag. Some of the Genos templates have it. To list a skill of your own, make a tag named `dashboard` in Manage tags and put it on the skill. A teammate's skill appears once you install it and the version you installed has the tag. A skill you installed, a Genos template included, appears once you update it to a version that has the tag. A dashboard that already uses a skill keeps running it and showing it, tag or not. Every run uses AI credits, and **AI effort** is shown for it. It can only be saved where you alone can read it. If a run fails, or you have no AI credits left, the previous page stays.
- **Share, edit and delete.** For your own dashboards, the Custom dashboards by AI tab has Share, Edit and Delete. **Share** opens the page's sharing window once the page exists. Every run checks that everyone who can open the page may see its data; for a page made by a skill that means only you. If someone may not, the run fails, and after 3 failed runs the schedule pauses. **Edit** opens the schedule form. **Delete** stops the updates and keeps the page as an ordinary note.
- **From an AI app.** A connected AI app (Claude, ChatGPT) can create or edit a dashboard schedule for you, including the chat it posts to and the place the page is saved. It asks for your approval first, and the same rules apply.

## AI use and credits

- Each ask, summary and AI report uses your plan's AI allowance. Depending on how your Genos is set up, this is either monthly AI credits or daily ask limits. Settings > Plan & Usage shows which one applies to you, and Settings > AI credit usage shows what used your credits.
- When credits run low, a long request may stop partway. When they run out, Genos cannot answer until they renew, or until you buy credits or upgrade. Search still works.

## Settings for Genos

All of these are in Settings > Genos. The gear in Spotlight and on the Genos page opens the first three, plus What Genos remembers.

- **AI model:** which model answers you. On some Genoses this shows an Effort choice (Low, Medium or High) instead. Free can use Low, Core can go up to Medium, and Pro and above can use High. Providers marked "Available soon" cannot be chosen yet.
- **Genos answers:** AI answers lets the Ask button send your question to Genos. When it is off, Spotlight shows search results only. Web search lets Genos use the web when it answers. It is off until you turn it on, needs AI answers to be on, and is included from Core up.
- **How much Genos writes:** Short, Standard or Long. This sets the length of the tasks, milestones, notes and plans Genos writes for you. Chat answers stay short at every level.
- **Genos Assist Schedules (Core and above):** Genos prepares a report at times you choose and puts it in your Inbox, or posts it in a chat. The reports are Group chat catch-up, Project updates, Milestone updates, Team activity, What is left from last week, What you did, What to do today, Dashboard page, and Run a skill (where Skills are on). Scheduled message is not a report: it sends a message you wrote to a group or project chat, as you. Some can run in AI mode, and Dashboard page keeps a living page: see "Scheduled reports by Genos AI, and dashboard pages" above. Core can have 5 schedules, Pro and Max 20. Click Run now to get a report straight away. A schedule pauses itself after 3 failed runs in a row.
- **What Genos remembers:** see and delete your Genos conversations. Here you also choose whether your answers may help teammates ("Let my answers help teammates", off by default for new accounts) and whether Genos notes what your connected AI apps do ("Note my activity", kept 180 days). You can see and delete what Genos stored, and set how Genos weighs things when it ranks your tasks.
