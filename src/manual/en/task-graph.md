---
id: task-graph
title: Task graph: Graph, Line map, Workload and Runway
settings: []
---

## Open the task graph

The task graph draws a milestone, or a top-level task, with everything under it. Opened from a task, it shows the whole tree that task sits in (a sub-task row in the task table shows only that sub-task and what is under it). Open it with **Open task graph** on a task or milestone (also on a sprint board card, a task table row, and a milestone card on the dashboard), or with Ctrl+Cmd+G on a Mac (Ctrl+Alt+G elsewhere) while one is open in the preview. The row at the top switches between four views of the same tasks: **Graph**, **Line map**, **Workload** and **Runway**. On a phone, Back closes the graph.

## Graph

Tasks as cards, joined by parent and blocker lines. You can rename a task, set its dates and status, add a sub-task and link tasks from here. To remove a line, click it (or press **L** on a card to pick one), then press Delete or Backspace. **Undo** brings it back. A line to a card of another project, or to a dimmed card, cannot be removed here.

## Line map

Each line is a chain of tasks, where one blocks the next, and each circle is a task on the day it is expected to finish. The thick line ends last, at the flag, so it sets when everything ends. An arrow goes from a task to one it blocks.

The colour of a line and the shape of its circle both show the task's status:

- **Not started:** grey, an empty circle.
- **In progress:** blue, a half-filled circle.
- **Waiting:** amber dots, a pause mark. The task is Pending or Blocked, or blocked by a task that is still open.
- **Done:** green, a check mark.
- **Late:** a red "!". The task cannot finish by its due date: the date has passed, what blocks it ends too late, or its start date is after it. Red on a line is the part past a due date.

A dashed circle is an estimated date. The names under the map explain each mark, and **How sure is this?** counts what the dates rest on. It also says when tasks share a person: Genos lets one person work on several tasks at once, so dates may be early.

- Rest the mouse on a circle to see the task and light its chain. Press it to open the task over the map; close it and you are back on the map, which shows what you changed.
- Lines with the fewest spare days come first. 12 are drawn, or more when needed to reach the whole thick line. A button under the map draws the rest.
- On a phone the map is a list from top to bottom.

## Change dates and links on the Line map

On the Line map you can plan by dragging:

- A line starts at a small dot: **filled** where a start date is set, **hollow** where Genos estimates it. Drag it to set the start date, the same way as a circle. A start stops at the due date, and a due date at the start. Milestones have one too, also on a project's Line map; moving a milestone's start moves no task. On a phone, tap a row's dots to pick the dates.
- When a task has both a start and a due date, the working days between them are its span, and its effort level is not used for the schedule. If something it is blocked by is still open on its start date, an amber band shows the overlap. It turns red only when that leaves no working day before the due date.
- To change a due date, drag a circle left or right. On a touch screen, press and hold it, then drag. With the keyboard, use Shift with Left or Right, then Enter to save or Escape to cancel. Nothing is saved until you drop it, and **Undo** puts the old date back. A task with a "~" date gets its first due date this way.
- The **Due** line of the milestone moves the same way: drag the line or its date, or focus the date and use Shift with Left or Right. On a phone, press and hold the **Due** row at the top of the list. A sprint's end cannot be moved here, nor can the date of a closed milestone.
- To mark one task as blocked by another, rest the mouse on the circle of the task that must finish first, then drag the small handle onto the task it blocks. On a phone, press and hold the blocked task and lift your finger, then use **Add to Blocked by**. With the keyboard, move to the blocked task and press **+**. A link that would make a loop is refused. To remove a link, press the × on its arrow or in the task's details; a link set on a parent task is removed there. **Undo** reverses it.

## Workload

Who carries what, counting the open tasks of this milestone or task only, in effort points. The sentence at the top says whether one person carries too much. Choose how to read it; the choice is remembered.

- **By person:** each person's open tasks, the highest Task Weight first. The thin line across a bar is an even share. Each task shows its effort as a small bar with its points (dashed when no effort level is set), and its priority, **Weight** and status in the colours the task table uses.
- **A bar's colour is its due date:** red is overdue only. The rest are greys, darkest for today, then this week and later; no date is hollow.
- **By due window:** the same work as a board: **Overdue**, **Today**, **This week**, **Later** and **No date**. A taller block is a bigger task. A task with no due date stays in **No date**; no date is guessed here.

## Runway

Open tasks ranked by how many working days each can slip. The line above says when the work finishes and how many tasks are late, over, have no spare day or have an estimated date. Tasks are grouped into **Start now** (nothing blocks them), **Waiting** and, when closed tasks are shown, **Done**.

- The line with a flag is the date to finish by. Red bars past it are days over, grey bars before it are spare days, and a dashed bar is an estimate. The key under the list names each mark.
- **Should have started** marks an Open task whose start date has passed.
- A task is under **Waiting** only for what blocks the task itself. What blocks the whole milestone is said once, in a **Blocked by** line above the views, and its tasks can still be under **Start now**.
- Showing closed tasks moves the list to **Done**.
- When tasks share a person, **How sure is this?** under the list says so: the dates may be early.
- Press a row to see who has it, what it is **Blocked by** and what it is **Blocking**.
- **Start** sets the task to WIP. To give a task a real due date, press its "~" date or **Set date**, check the date and press **Save**.

## A project's milestones

**Open milestone graph** (above the sprint board, the task table and the dashboard; on a phone, in the project's **⋮** menu) draws every milestone of a project. It has four views:

- **Graph:** milestones as cards, joined by blocker lines.
- **Line map:** the open milestones that block each other, on their due dates. The arrow points to the blocked one. Press a milestone to open its own task graph on Line map. On the wide map (not a phone's list), drag its circle left or right, or use Shift with Left or Right, to change its due date.
- **Workload:** who carries what across the open milestones and the tasks in no milestone, in effort points. **By person** lists each person's milestones and **By due window** draws them as blocks. Colour and **Weight** are the milestone's, not its tasks'. Press a title to open that milestone's Workload.
- **Runway:** a verdict for each open milestone: **Late**, **Will miss its date**, **Only waiting**, **On track**, **No due date** or **No open tasks**. Its **Earliest finish** is a "~" date that assumes tasks can run side by side, so the real date can be later. Press a title to open that milestone's Runway.

## Working days

A project's **working days** are Monday to Friday unless the project says otherwise. The project's owner or an editor picks any days of the week; others can see them. At least one day stays on. The change is saved at once.

- In a task graph or milestone graph, press the calendar icon near the close button. The project profile opens at **Working days**. When the days are not Monday to Friday, the button also shows the week as seven small bars: tall for a working day, short for a day off.
- From Tasks, press the project's picture at the top (on a phone, the project's name) to open the project profile, then find **Working days**.
- The schedule views count only those days and shade the others. Estimates, spare days and days over follow them.
- A due date can be on any day: one on a day off is drawn on that day and counts to the end of it.

## Closed tasks

The eye button shows or hides closed and rejected tasks in every view. They are hidden until you ask, and this browser remembers your choice. In **Graph**, hiding a closed task also hides what is under it. When they are shown, **Line map** draws them as a green circle with a check mark, **Workload** lists them without counting them and **Runway** groups them under **Done**. A project's views list closed milestones the same way. The sentences and counts always read open work only.

## The view that opens first

Press the pin beside the views to open every task graph on the view you are looking at. A pin marks that view. It is one choice for all task graphs and milestone graphs, and it follows your account to other devices. A graph that does not have your view opens on **Graph**.

## Words and numbers

- **Dates with "~"** are estimated by Genos for an open task with no due date. It starts today, on its start date or after what it is blocked by (whichever is latest; a task with both a start and a due date keeps them) and takes 1 to 5 working days by its effort level: Minimal 1, Low 1, Moderate 2, High 3, Extensive 5, and 1 if none is set. Only the project's working days count (see **Working days** above). Nothing is saved until you set a date. A Line map draws these dashed.
- **Spare days** are how many working days a task can slip before it pushes past the due date of this milestone or task, or a parent task's due date. Without a due date it is measured against the sprint end, or else against the last expected finish.
- **Over** means how many working days too late a task is expected to finish. A task past its own due date is over.
- **Effort points** say how big a task is, from its effort level: Minimal 1, Low 2, Moderate 3, High 4, Extensive 5. A task without one counts 1.
- **Weight** is Task Weight, 1 to 25: priority times how soon the task must start. Without a due date it is only the priority. The highest should be started first.
- **Too much** marks a person with at least 1.5 times an even share and at least 3 points more than it. An even share is the points that have an assignee, divided by the number of people with open tasks here. With one person there is nobody to compare with.

Rest on, focus or tap a word, figure or estimated date in these views to read what it means.
