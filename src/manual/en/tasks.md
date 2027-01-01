---
id: tasks
title: Tasks and projects
settings:
    [
        tasks,
        tasks.quickAddRequiredFields,
        tasks.autoCloseOnPrMerge,
        tasks.autoSyncCalendar,
        integrations,
    ]
---

## Projects

A project holds tasks, milestones and sprints, and it has its own chat. Create one with **New Project** in the Tasks sidebar. Choose Public Project (the team can see it) or Private Project (members only). A private project can also be hidden, so only its members can see that it exists. Each project has a short code, so its tasks get readable IDs like WRD-12.

- **Customize Task Fields** sets which fields are required and their default values for new tasks and milestones. Only the project owner and editors can change these.
- **Custom fields** (Tag, Text, Date or Member) apply to every task, sub-task and milestone in the project. They show in the task panel and as table columns. Owners and editors manage them.
- **Statuses and automation** (the project's "…" menu, owner and editors) lets a project name and colour its own statuses. **Set up statuses** adds the built-ins, including **Ready** (checked and ready to start); then add, rename, recolour, order, set a default, turn off (Ready, WIP, Pending and Rejected) or delete. The statuses are one list, and each says what it **Counts as**: Open, WIP, Blocked, Pending, Closed or Rejected. Board columns, filters, overdue, progress and automations read that, so Ready counts as Open and is not done. You choose it when you add a status, and can change it while no task, milestone or automation rule uses the status (a built-in's is fixed). A status moves up or down among the ones that count as the same. Milestones use the project's statuses too: pick one on the milestone. **Show a column for each status**, at the top of the Statuses tab, replaces the board's columns with one per status for everyone in the project; use it when your team moves work through steps such as Ready or QA. It is off until you turn it on. Its **Automation** tab holds the project's automation rules, described below.
- **Quick actions** are the buttons at the top of a task or milestone, such as **Start Task**, **Complete Task**, **Resume Task** and **Reopen**. Each one belongs to a status: the first action for the item's status is the button, and any others are in the menu beside it. Pressing one is the same as choosing that status. A project's owner and editors change them in **Statuses and automation** → **Quick actions** (set up statuses first): add an action (a status before, a status after and a title), rename one, reset a default title, turn one off, delete or reorder. A default title is shown in each person's language; a title you type shows as typed to everyone. A status you added has no button until you add an action for it. A project that is archived or shared with you as View only has no buttons.
- **Flow**, the fourth tab of **Statuses and automation**, is a picture of how work moves in the project. Statuses are boxes in columns (**Not started**, **In progress** with **Waiting** for Blocked and Pending, **Finished**), a solid arrow is a quick action and a dashed arrow with a lightning mark is an automation rule. It shows only what the project’s quick actions and rules do, and nothing can be changed from it. Press an arrow to read what it does; the project’s owner and editors can open its editor from there. Press a status to see the arrows into and out of it. A warning mark means a rule never runs (a rule above it with the same trigger and no conditions always acts first) or does not run right after another rule (a rule’s change starts no other rule). Switch between **Tasks** and **Milestones**, and between **Diagram** and **List**, which says the same in words. On a phone the diagram runs from top to bottom. Genos’s own moves (an open blocker sets Blocked, a merged pull request closes a task) are not drawn. A project’s owners and editors also see, in a column on the left (first on a phone), a box **Arrives from** each other project whose rule moves tasks here, with a dashed arrow to the status the task gets; you see only the projects you own or edit yourself, and that box has no edit button because the rule is changed in its own project.
- **Templates:** any project member can add task and milestone templates for the project.
- **Project profile:** press the project's picture at the top of Tasks (on a phone, the project's name) to see its members and to set its **Working days**, Monday to Friday unless you change them.
- **Labels:** project labels group projects in the Tasks sidebar, and you can filter the sidebar by label.
- **Import tasks from CSV…** brings in tasks from a CSV file. A Jira or Notion export is recognized, and a Jira JSON export also brings comments. Only the owner or an editor of the project can import. When a file is not UTF-8, the column step shows **File encoding**, and when a date could be read as day-first or month-first, **Date order**. Check the sample text before you go on.
- **Export tasks as CSV** downloads the project's tasks as one file for a spreadsheet: title, description, status, priority, assignee (email), dates, tags, parent and ID. Deleted tasks are left out, and so are comments and attachments. Any member of the project's team who is on the project can export; guests and people from a connected team cannot. The file imports back with "Import tasks from CSV…", up to 1,000 tasks and 5 MB at a time: split a larger file and import the parts in order. The import does not bring back milestones (each comes back as an ordinary task) or your own status names (the built-in status is kept), and it cuts a description longer than 20,000 characters. Where text could be read as a formula by a spreadsheet, the file has an apostrophe in front of it; importing the file back removes it.
- **Archiving:** the owner can archive a project. It keeps everything but is read-only until it is unarchived.

## Tasks

- A task has a status (Open, WIP, Pending, Blocked, Closed or Rejected, shown under the project's own names where it set statuses up), a priority, an effort level, an assignee, optional collaborators, start and due dates, tags and a description. Collaborators must be members of the project. The assignee list shows the project's people first, then the rest of the team marked **Not in this project**. Picking one of those asks to add them to the project first; only a project member can add people.
- **Rejected** means a task will not be done. It is finished but not completed: it leaves the progress bar, its sub-tasks read as rejected unless they are already closed, and it no longer blocks other tasks.
- A task has four tabs: Comments, Notes, Attachments and Activity. Activity records every change to the task, and you can restore an earlier description from it.
- **Sub-tasks:** break work down with sub-tasks. A task's page shows the sub-tasks under it.
- **Dependencies:** under Dependencies, mark which tasks a task is **Blocked by** and which it is **Blocking**. Tasks in other projects of the same team can be linked too. While a task has an open blocker, Genos sets it to Blocked. When the last blocker closes, it returns to Open, or to Pending (with the project's own status name) if it was Pending before. This only happens if its status is still Blocked; if you set another status yourself, Genos leaves it alone.
- **Task graph:** shows the task tree and its dependencies, and when the work will finish. See the page “Task graph: Graph, Line map, Workload and Runway”.
- **Task Weight (1–25):** combines priority with time pressure, and a bigger effort level starts the pressure earlier. It drives the **By weight** order in Up Next and **Top by Weight**. Team Capacity and Pace show the load on the project and how fast its work moves.
- **Comments:** comments support @-mentions and reactions.
- **Reminders:** use **Remind me…** in a task's or milestone's ⋮ menu to be reminded about it at a time you choose. Only you see it. It still comes if the task is closed by then.
- **Repeat:** when your Genos has repeating tasks turned on, press the repeat button (two arrows in a loop) next to a task's due date to have it created again: **Daily**, **Weekdays**, **Weekly** (on the days you pick) or **Monthly** (on a day of the month; a short month uses its last day). **Create it** makes a weekly or monthly task 1, 3 or 7 days before its due date. The panel shows the next dates. Nothing repeats until you press the filled repeat button in the panel (**Save** when the task already repeats).
    - Each new task is a copy of the newest one, with the next due date. An earlier task that is not done stays open: the task then shows how many earlier ones are still open, and a press opens one.
    - **Pause** stops new tasks until you press **Resume**; nothing is made up for the time between. **Stop** ends the repeat. Its tasks stay in both cases.
    - A repeat pauses itself and tells you in the Inbox when 10 of its tasks are open or all of them were deleted or moved.
    - A small repeat mark shows these tasks in the table, on the board and in the phone list. Repeating tasks need the Core plan or higher, up to 20 at a time in a project.

## Milestones, sprints and views

- **Milestones:** a milestone groups tasks toward one goal and shows their progress. Assign tasks to it, then use **Start Milestone** and **Complete Milestone**. Milestones can sit in folders, and you can star them into Favorites.
- **Sprints:** **Sprint settings** sets a project's sprint length and start day, and can generate upcoming sprints automatically.
- **Views:** the **Sprint Board** shows tasks in columns by status. The **Task Table** is a sortable, filterable grid. Both work from the keyboard (see Settings → Shortcuts).
- **Filtering by status:** in a project with its own statuses, the table's **Status** filter lists them in one list; tick the ones you want. Saved filters remember them.
- **Board columns:** the board has a column per category. With **Show a column for each status** on, it has a column per status, and dropping a card in one gives it that status. A turned-off status keeps a column while cards still have it.
- **Saved filters:** **Saved Filters** saves the current filters under a name. Everyone in the project can use it.
- **Expand all and Collapse all:** with a single milestone filtered in the task table, two buttons left of **Saved Filters** open every sub-task row at every level, or close them again.
- **Quick add:** in the task table, a quick task needs only a title. To apply the project's required fields there too, turn on Settings → Tasks → Quick task creation.

## Automation rules and guards

A project can have **automation rules**: when something happens to one of its tasks or milestones, Genos can move it to another project, set its status, assign it or add a tag. Rules need the Core plan or higher. The project's owner and editors write them: open the project's "…" menu → **Statuses and automation** → **Automation** → **New rule**.

- **Writing a rule:** name it, then fill the sentence. **When** (**Tasks** or **Milestones**, then: the status becomes, one is created, a tag is added, the assignee changes), **If** (conditions that must all hold; with none, every task or milestone) and **Then** (move to another project, set a status, assign someone, add a tag).
- **Preview before it is on:** **Preview matches** lists the tasks or milestones that match right now and what the rule would do to each, with the reason where it would not. Nothing changes until the next change that fits. Then **Save and turn on** or **Save, keep off**.
- **Order and on/off:** rules are listed in the order they are tried. Move one from its "…" menu or with Alt+↑ / Alt+↓. The switch turns a rule off at once; turning it on shows the preview first. **Recent runs** says what a rule did lately.

- **What sets a rule off:** a task is created, its status or assignee changes, or a tag is added. A rule can also ask for conditions, such as a tag, the assignee, the priority or the milestone.
- **One rule per change:** rules are tried in order, and only the first one that matches acts. What a rule does never sets off another rule.
- **Who it acts as:** a rule runs as the person who last saved it, who must be the project's owner or an editor and a member of the destination project.
- **What moves:** the task takes its sub-tasks, comments, notes and chat card with it. It gets a new ID, and the old ID still works. Tags carry over when the destination has a tag of the same name.
- **What you see:** the task's Activity tab says it was moved by the rule, or why the rule was not applied. The old project's chat gets one line saying a rule moved a task; it names the task and the new project only to people who can open them. The assignee is told.
- **Milestones:** a rule set to **Milestones** reads the milestone's own status, tags and assignees, and cannot use a “milestone” condition (switching a rule to milestones removes it). Moving a milestone moves every task under it and clears the sprint and folder. A rule that assigns someone makes that person the milestone's only assignee.

**Guards.** A rule never moves a task to another team, or to a project that somebody could read who cannot read this one, so a private project's tasks never move to a public one. A sub-task does not move without its parent. A task that rules have acted on several times within an hour is left alone for a while. A rule whose owner can no longer run it is turned off. A milestone with more than 200 tasks under it is not moved by a rule, and its Activity says so. Rules apply to one milestone at most twice within an hour.

## Keeping a project tidy

When AI apps write many of the tasks, duplicates and loose ends pile up. Genos finds them by fixed rules, with no AI and no credits, and nothing changes until you press something.

**Tidy check** is a report (Core and above). Add it in Settings → Genos → Schedules: the suggested **Tidy check** needs one tap and runs every Monday at 09:00, or make your own schedule for one project or all of yours. It is sent only when there is something to tidy. The lines are grouped by the question they ask. The first group is open; the others wait until you open them. Each line says in a few words why it is there and has two answers:

| Question                                                                                                | Your two answers                                                             |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Their parent is finished. Are these done too?                                                           | **Close it**, or **Move it…** under another task or milestone, or under none |
| Nothing has happened for a long time (open or waiting for 30 days). Still needed?                       | **Keep** or **Won't do**                                                     |
| Marked in progress, but nothing has happened for 14 days. Is someone still on it?                       | **Back to Open** or **Keep**                                                 |
| Marked Blocked, but nothing blocks them. Can they start?                                                | **Set Open** or **Keep Blocked**                                             |
| Open, but they wait for another task. Mark them Blocked?                                                | **Set Blocked** or **Keep Open**                                             |
| All sub-tasks finished 7 days ago or more. Is the parent done?                                          | **Close it** or **Keep open**                                                |
| Due after their milestone ends. Which date moves?                                                       | the task's date or the milestone's                                           |
| These dates cannot both be true (due before it starts, or before a task it waits for). Which one moves? | one date or the other                                                        |
| Same work twice? One of the two may have been closed in the last 30 days.                               | **Compare** or **Different**                                                 |
| No parent and no milestone, in a project that usually gives its tasks one. Where do they belong?        | **Put under** the place Genos suggests, or **Choose a place…**; or **Keep**  |

A numbered follow-up, such as "phase 2" after "phase 1", is not the same work as the one before it.

What happens when you answer (in the web app; the iPhone app shows the lines without the buttons):

- The result shows on the line, with **Undo**. If nothing could be done, the line says why. A task that changed after the report was made is left as it is.
- Genos asks first when the task is someone else's, or when closing it would leave open sub-tasks under a finished task. Only members of a project can change its milestone's date.
- **Keep** leaves the task as it is, and no report brings it up again until it changes. It stays in your top items and suggestions: only **Not important**, in other reports, takes it out of those. Settings → Genos → What Genos remembers lists it, and you can clear it there. If you have turned off remembering answers, the next report asks again.
- A due date that is already past is not offered: you pick the new date.
- **Compare** shows the two tasks, and **Mark as the same** keeps one of them. It gets the other's open sub-tasks, blockers and pull requests, both get a comment with a link, and the other is rejected. It is not a merge. When something would be left behind, the two are only linked. **Different** means Genos will not pair those two again.
- **Look deeper (uses AI credits)**, under the report, opens Genos with the question filled in. No credits are used until you send it, and nothing changes until you approve.

**How this project is managed** is a card at the top of Task Stats → **Project**, on every plan, for members of the project. It counts the last 7 days: new tasks (made by AI apps or by people), closed tasks, new tasks that have a parent or milestone, and the things to tidy now. Press a number to see its list; the list of things to tidy has the same buttons. **What AI changed** opens Agent Activity. "By AI" means a connected AI app or an API key; Genos's own assistant counts as the person who asked.

**A hint while you type.** When the project already has a task or milestone that is very likely the same work as the title of your new task, a line **Looks like** appears under it with **Open it**. You can still create your task.

## GitHub and Google Calendar

- Connect GitHub in Settings → Integrations. When your Genos has the GitHub App turned on:
    - A team owner or editor installs the Genos GitHub App for the team.
    - Each person then authorizes it.
    - The app is read-only and has no code access. It sees only the repositories chosen in the team's installation.
    - An older GitHub connection shows as a legacy connection, with **Reconnect**.
- Paste a pull request link into a task's Links field to see its state and checks on the task.
- Settings → Tasks → **Close my tasks when their PR merges** closes a task you are assigned to when a pull request whose branch name contains the task ID merges. It is on by default for new accounts (accounts made earlier keep their choice).
- Settings → Tasks → **Auto-sync task due dates** adds tasks with due dates to your Google Calendar as all-day events. It only works one way: deleting an event in Google doesn't change your tasks.
