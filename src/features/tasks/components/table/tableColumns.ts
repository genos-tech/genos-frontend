// Column definitions for the table
export type ColumnDef = {
    field: string;
    // `headerName` is the resolved label that gets rendered. It's filled
    // in at render time from `headerLabelKey` (or stays empty for the
    // expand column). Kept on the type so downstream consumers can read
    // the rendered label without re-resolving from the i18n catalog.
    headerName: string;
    // Key into `t.tasks.table.columns` used to localize the header. The
    // expand column has no label so it omits the key.
    headerLabelKey?: keyof (typeof import("../../../../i18n/locales/en/tasks").tasks)["table"]["columns"];
    width: number;
    minWidth?: number;
    maxWidth?: number;
    align?: "left" | "center" | "right";
    editable?: boolean;
    hidden?: boolean;
    resizable?: boolean;
};

export const defaultColumns: ColumnDef[] = [
    { field: "__expand", headerName: "", width: 16, align: "center", resizable: false },
    {
        field: "id",
        headerName: "ID",
        headerLabelKey: "id",
        // Wide enough for "MIP-1150" + the open icon on one line (it wrapped at 100).
        width: 124,
        align: "center",
        resizable: false,
    },
    {
        field: "status",
        headerName: "Status",
        headerLabelKey: "status",
        // Wide enough for "Rejected" with its icon (it was cut at 105).
        width: 118,
        minWidth: 80,
        align: "center",
        editable: true,
        resizable: true,
    },
    {
        field: "tags",
        headerName: "Tags",
        headerLabelKey: "tags",
        width: 110,
        minWidth: 80,
        align: "center",
        resizable: true,
    },
    {
        field: "title",
        headerName: "Title",
        headerLabelKey: "title",
        width: 300,
        minWidth: 150,
        maxWidth: 800,
        align: "left",
        editable: true,
        resizable: true,
    },
    {
        field: "assigneeId",
        headerName: "Assignee",
        headerLabelKey: "assignee",
        width: 150,
        minWidth: 150,
        maxWidth: 400,
        align: "left",
        editable: true,
        resizable: true,
    },
    {
        // Compact PR-state badge surfaced when the task has at least
        // one GitHub PR URL in `links`. State is fetched lazily via
        // `prStatusCache`; the column otherwise renders blank.
        //
        // Hidden by default — opt-in via the table's column-settings
        // gear. Teams that don't use the GitHub integration shouldn't
        // see an empty column taking up table real estate.
        field: "pr",
        headerName: "PR",
        headerLabelKey: "pr",
        // Each chip now carries its PR number (`#443`, about 60px), and the
        // cell wraps: a narrow column stacks the chips, a wide one (up to
        // `maxWidth`) keeps several on one line (MIP-1032).
        width: 96,
        minWidth: 72,
        maxWidth: 360,
        align: "center",
        resizable: true,
        hidden: true,
    },
    {
        field: "priority",
        headerName: "Priority",
        headerLabelKey: "priority",
        width: 100,
        minWidth: 80,
        align: "center",
        editable: true,
        resizable: true,
    },
    {
        field: "effortLevel",
        headerName: "Effort Level",
        headerLabelKey: "effortLevel",
        // Room for the colored chip ("Extensive" with its dot) without cutting it.
        width: 124,
        minWidth: 100,
        align: "center",
        editable: true,
        resizable: true,
    },
    {
        // Derived "Task Weight" = priority × urgency (1..25). Read-only —
        // it recomputes from the row's priority + due date (no persisted
        // value), so editing those two cells is how you change it.
        field: "weight",
        headerName: "Weight",
        headerLabelKey: "weight",
        width: 90,
        minWidth: 70,
        align: "center",
        resizable: true,
    },
    {
        field: "daysLeft",
        headerName: "Days Left",
        headerLabelKey: "daysLeft",
        width: 100,
        minWidth: 80,
        align: "center",
        resizable: true,
    },
    {
        field: "dueDate",
        headerName: "Due Date",
        headerLabelKey: "dueDate",
        width: 110,
        minWidth: 80,
        align: "center",
        editable: true,
        resizable: true,
    },
    {
        // Surfaced only when the current filtered list contains at least
        // one milestone — see the `hasMilestoneInDisplay` gate in
        // DraggableTaskTable. Read-only: editing a task's sprint goes
        // through SprintMilestonePicker in the task preview pane.
        field: "sprint",
        headerName: "Sprint",
        headerLabelKey: "sprint",
        width: 130,
        minWidth: 90,
        maxWidth: 240,
        align: "center",
        resizable: true,
    },
    {
        field: "updatedAt",
        headerName: "Last Updated",
        headerLabelKey: "updatedAt",
        width: 180,
        minWidth: 120,
        align: "center",
        resizable: true,
    },
    {
        // When the task, or anything under it, last had real progress
        // (MIP-1351). Differs from "Last Updated" only for a parent or
        // milestone whose CHILD changed. Read-only; shown as an age.
        field: "lastProgressAt",
        headerName: "Last Progress",
        headerLabelKey: "lastProgressAt",
        width: 130,
        minWidth: 100,
        align: "center",
        resizable: true,
    },
    {
        field: "createdDate",
        headerName: "Created Date",
        headerLabelKey: "createdDate",
        width: 120,
        minWidth: 100,
        align: "center",
        resizable: true,
    },
];

// For backwards compatibility
export const columns = defaultColumns;

// Leading columns the user cannot reorder or hide. `__expand` is the
// subtask-tree chevron (purely UI mechanics) and `id` is the task's
// human identifier — both are essential and pinned at the front of the
// table regardless of column-settings state.
export const FIXED_LEADING_FIELDS: readonly string[] = ["__expand", "id"];
