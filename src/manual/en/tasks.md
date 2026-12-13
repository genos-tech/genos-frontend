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
- **Labels:** project labels group projects in the Tasks sidebar, and you can filter the sidebar by label.
- **Import tasks from CSV…** brings in tasks from a CSV file. A Jira or Notion export is recognized, and a Jira JSON export also brings comments. Only the owner or an editor of the project can import.
- **Archiving:** the owner can archive a project. It keeps everything but is read-only until it is unarchived.

## Tasks

- A task has a status (Open, WIP, Pending, Blocked, Closed or Rejected, shown under the project's own names where it set statuses up), a priority, an effort level, an assignee, optional collaborators, start and due dates, tags and a description. Collaborators must be members of the project.
- **Rejected** means a task will not be done. It is finished but not completed: it leaves the progress bar, its sub-tasks read as rejected unless they are already closed, and it no longer blocks other tasks.
- A task has four tabs: Comments, Notes, Attachments and Activity. Activity records every change to the task, and you can restore an earlier description from it.
- **Sub-tasks:** break work down with sub-tasks. A task's page shows the sub-tasks under it.
- **Dependencies:** under Dependencies, mark which tasks a task is **Blocked by** and which it is **Blocking**. Tasks in other projects of the same team can be linked too. While a task has an open blocker, Genos sets it to Blocked. When the last blocker closes, it returns to Open. This only happens if its status is still Blocked; if you set another status yourself, Genos leaves it alone.
- **Task graph:** shows the task tree and its dependencies, and when the work will finish. See “The task graph and its views” below.
- **Task Weight (1–25):** combines priority with time pressure, and a bigger effort level starts the pressure earlier. It drives the **By weight** order in Up Next and **Top by Weight**. Team Capacity and Pace show the load on the project and how fast its work moves.
- **Comments:** comments support @-mentions and reactions.
- **Reminders:** use **Remind me…** in a task's or milestone's ⋮ menu to be reminded about it at a time you choose. Only you see it. It still comes if the task is closed by then.

## The task graph and its views

The task graph draws a milestone, or a top-level task, with everything under it. Opened from a task, it shows the whole tree that task sits in (a sub-task row in the task table shows only that sub-task and what is under it). Open it with **Open task graph** on a task or milestone (also on a sprint board card, a task table row, and a milestone card on the dashboard), or with Ctrl+Cmd+G on a Mac (Ctrl+Alt+G elsewhere) while one is open in the preview. The row at the top switches between four views of the same tasks: **Graph**, **Line map**, **Workload** and **Runway**.

### Open this first

Press **Open this first** beside the views to open every task graph on the view you are looking at. A pin marks that view. It is one choice for all task graphs and milestone graphs, and it follows your account to other devices. A graph that does not have your view opens on **Graph**.

### Closed tasks

The eye button shows or hides closed and rejected tasks in every view. They are hidden until you ask, and this browser remembers your choice. In **Graph**, hiding a closed task also hides what is under it. When they are shown, **Line map** draws them as a green circle with a check mark, **Workload** lists them without counting them and **Runway** groups them under **Done**. A project's views list closed milestones the same way. The sentences and counts always read open work only.

### Words and numbers

- **Dates with "~"** are estimated by Genos for an open task with no due date. It starts today, on its start date or after what it is blocked by (whichever is latest) and takes 1 to 5 working days by its effort level: Minimal 1, Low 1, Moderate 2, High 3, Extensive 5, and 1 if none is set. Only the project's working days count (see **Working days** below). Nothing is saved until you set a date. A Line map draws these dashed.
- **Spare days** are how many working days a task can slip before it pushes past the due date of this milestone or task, or a parent task's due date. Without a due date it is measured against the sprint end, or else against the last expected finish.
- **Over** means how many working days too late a task is expected to finish. A task past its own due date is over.
- **Working days** are Monday to Friday unless the project says otherwise. The project's owner or an editor picks any days of the week in the project profile, under **Working days**. In a task graph, the calendar icon next to the close button opens the profile at that row. The schedule views count only those days and shade the others. A due date can be on any day: one on a day off is drawn on that day and counts to the end of it.
- **Effort points** say how big a task is, from its effort level: Minimal 1, Low 2, Moderate 3, High 4, Extensive 5. A task without one counts 1.
- **Weight** is Task Weight, 1 to 25: priority times how soon the task must start. Without a due date it is only the priority. The highest should be started first.
- **Too much** marks a person with at least 1.5 times an even share and at least 3 points more than it. An even share is the points that have an assignee, divided by the number of people with open tasks here. With one person there is nobody to compare with.

Rest on, focus or tap a word, figure or estimated date in these views to read what it means.

### Graph

Tasks as cards, joined by parent and blocker lines. You can rename a task, set its dates and status, add a sub-task and link tasks from here. To remove a line, click it (or press **L** on a card to pick one), then press Delete or Backspace. **Undo** brings it back. A line to a card of another project, or to a dimmed card, cannot be removed here.

### Line map

Each line is a chain of tasks, where one blocks the next, and each circle is a task on the day it is expected to finish. The thick line ends last, at the flag, so it sets when everything ends. An arrow goes from a task to one it blocks.

The colour of a line and the shape of its circle both show the task's status:

- **Not started:** grey, an empty circle.
- **In progress:** blue, a half-filled circle.
- **Waiting:** amber dots, a pause mark. The task is Pending or Blocked, or blocked by a task that is still open.
- **Done:** green, a check mark.
- **Late:** a red "!". Red on a line is the part past a due date.

A dashed circle is an estimated date. The names under the map explain each mark, and **How sure is this?** counts what the dates rest on. It also says when tasks share a person: Genos lets one person work on several tasks at once, so dates may be early.

- Rest the mouse on a circle to see the task and light its chain. Press it to open the task over the map; close it and you are back on the map, which shows what you changed.
- Lines with the fewest spare days come first. 12 are drawn, or more when needed to reach the whole thick line. A button under the map draws the rest.
- On a phone the map is a list from top to bottom.
- To change a due date, drag a circle left or right. On a touch screen, press and hold it, then drag. With the keyboard, use Shift with Left or Right, then Enter to save or Escape to cancel. Nothing is saved until you drop it, and **Undo** puts the old date back. A task with a "~" date gets its first due date this way.
- The **Due** line of the milestone moves the same way: drag the line or its date, or focus the date and use Shift with Left or Right. On a phone, press and hold the **Due** row at the top of the list. A sprint's end cannot be moved here, nor can the date of a closed milestone.
- To mark one task as blocked by another, rest the mouse on the circle of the task that must finish first, then drag the small handle onto the task it blocks. On a phone, press and hold the blocked task and lift your finger, then use **Add to Blocked by**. With the keyboard, move to the blocked task and press **+**. A link that would make a loop is refused. To remove a link, press the × on its arrow or in the task's details; a link set on a parent task is removed there. **Undo** reverses it.

### Workload

Who carries what, counting the open tasks of this milestone or task only, in effort points. The sentence at the top says whether one person carries too much. Choose how to read it; the choice is remembered.

- **By person:** each person's open tasks, the highest Task Weight first. The thin line across a bar is an even share. Each task shows its effort as a small bar with its points (dashed when no effort level is set), and its priority, **Weight** and status in the colours the task table uses.
- **A bar's colour is its due date:** red is overdue only. The rest are greys, darkest for today, then this week and later; no date is hollow.
- **By due window:** the same work as a board: **Overdue**, **Today**, **This week**, **Later** and **No date**. A taller block is a bigger task. A task with no due date stays in **No date**; no date is guessed here.

### Runway

Open tasks ranked by how many working days each can slip. The line above says when the work finishes and how many tasks are past their due date, over, have no spare day or have an estimated date. Tasks are grouped into **Start now** (nothing blocks them), **Waiting** and, when closed tasks are shown, **Done**.

- The line with a flag is the date to finish by. Red bars past it are days over, grey bars before it are spare days, and a dashed bar is an estimate. The key under the list names each mark.
- A task is under **Waiting** only for what blocks the task itself. What blocks the whole milestone is said once, in a **Blocked by** line above the views, and its tasks can still be under **Start now**.
- Showing closed tasks moves the list to **Done**.
- When tasks share a person, **How sure is this?** under the list says so: the dates may be early.
- Press a row to see who has it, what it is **Blocked by** and what it is **Blocking**.
- **Start** sets the task to WIP. To give a task a real due date, press its "~" date or **Set date**, check the date and press **Save**.

### A project's milestones

**Open milestone graph** (above the sprint board, the task table and the dashboard; on a phone, in the project's **⋮** menu) draws every milestone of a project. It has four views:

- **Graph:** milestones as cards, joined by blocker lines.
- **Line map:** the open milestones that block each other, on their due dates. The arrow points to the blocked one. Press a milestone to open its own task graph on Line map. On the wide map (not a phone's list), drag its circle left or right, or use Shift with Left or Right, to change its due date.
- **Workload:** who carries what across the open milestones and the tasks in no milestone, in effort points. **By person** lists each person's milestones and **By due window** draws them as blocks. Colour and **Weight** are the milestone's, not its tasks'. Press a title to open that milestone's Workload.
- **Runway:** a verdict for each open milestone: **Late**, **Will miss its date**, **Only waiting**, **On track**, **No due date** or **No open tasks**. Its **Earliest finish** is a "~" date that assumes tasks can run side by side, so the real date can be later. Press a title to open that milestone's Runway.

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

## GitHub and Google Calendar

- Connect GitHub in Settings → Integrations. When your Genos has the GitHub App turned on:
    - A team owner or editor installs the Genos GitHub App for the team.
    - Each person then authorizes it.
    - The app is read-only and has no code access. It sees only the repositories chosen in the team's installation.
    - An older GitHub connection shows as a legacy connection, with **Reconnect**.
- Paste a pull request link into a task's Links field to see its state and checks on the task.
- Settings → Tasks → **Close my tasks when their PR merges** closes a task you are assigned to when a pull request whose branch name contains the task ID merges. It is on by default for new accounts (accounts made earlier keep their choice).
- Settings → Tasks → **Auto-sync task due dates** adds tasks with due dates to your Google Calendar as all-day events. It only works one way: deleting an event in Google doesn't change your tasks.
