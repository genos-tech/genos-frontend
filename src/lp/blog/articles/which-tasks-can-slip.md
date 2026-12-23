<!-- Generated from genos-docs/marketing/blog/which-tasks-can-slip.md. Run npm run blog:sync; do not edit this copy directly. -->

![The task graph's Runway view of a milestone: open tasks ranked by spare working days, with one task shown in red as two days over its due date](/lp/guide/en/runway.webp)

```flow
Link what blocks what
See which tasks can slip
See who carries too much
Move a date by dragging
```

It is Wednesday and the milestone is due Friday week. One task is late. Does it matter? A list cannot say: it may have three spare days, or hold up everything behind it.

## Why it is hard

A task list shows each task alone. The order the work has to happen in lives in people's heads, and so does who already has too much on their plate. So the late task that does not matter gets all the attention, and the quiet one that blocks five others is found on Thursday.

A Gantt chart is one answer, but you draw and keep every bar by hand. Often you only want to know what to look at first.

## How Genos helps

Open the **task graph** on a milestone, or on a whole project, and switch between its views. They read the same tasks, due dates and blocking links.

```flow
Graph: tasks and links
Line map: tasks on their days
Runway: how far each can slip
Workload: who carries what
```

- **Line map.** Each line is a chain of tasks where one blocks the next, and each circle is a task on the day it is expected to finish. The thick line ends last, at the flag, so it sets when everything ends. A red mark shows a task that cannot meet its due date. To change a due date, drag its circle. To say that one task blocks another, drag from its handle onto the other. **Undo** takes a change back.
- **Runway.** Open tasks ranked by how many working days each can slip. A line above says when the work is expected to finish and how many tasks are late. Tasks that nothing blocks sit under **Start now**, the rest under **Waiting**. A blocked milestone still shows which tasks can start.
- **Workload.** Open tasks per person, in effort points, with a line for an even share. It says so when one person carries clearly more than an even share. A second layout sorts it by due window: overdue, today, this week, later, no date.

On a project, the same views cover its milestones: which ones block each other, who carries what across them, and a verdict for each (late, will miss its date, only waiting, on track).

## What you get

- **A first place to look.** Tasks with the fewest spare days come first, whatever their title.
- **Dates you move by dragging.** No form, and Undo if you slip.
- **A fairer split.** Overload shows before the deadline, not after.
- **Your own week.** Genos counts the project's working days, which a project owner or editor can change, and a due date on a day off still counts on that day.

## What it does not do

The finish dates are estimates. For a task with no due date, Genos starts it today, on its start date or after what blocks it, whichever is latest, and gives it 1 to 5 working days from its effort level. It lets one person work on several tasks at once, so dates can be early; the view says so when people overlap. Use it to see the order of work, not as a promise of a date.

## How to start

1. In one milestone, mark what blocks what, and set due dates and effort levels.
2. Open the task graph from the milestone. Pick **Runway**, then **Line map** and **Workload**.
3. Check the working days with the calendar icon next to the close button.

On a phone the Line map is a list, and you set dates by tapping a row's dots. To start with the links themselves, read [See what a task is waiting on](/blog/see-what-a-task-is-waiting-on).
