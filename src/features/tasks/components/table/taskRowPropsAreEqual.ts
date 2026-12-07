import type { DraggableTaskRowProps } from "./DraggableTaskRow";

// Memoized export. The comparator covers every prop that affects this
// row's visible output. State-manager objects (`useTM`, `useTEM`, `useCM`,
// `useUISM`) and callbacks (`onRowUpdate`, `onRequestPreview`,
// `toggleExpand`, `setMyself`, `onQuickAddChild`) are intentionally
// excluded — they're recreated on every parent render but only their
// stable setter methods are invoked from this component's handlers,
// never read at render time. `onQuickAddChild` in particular must stay
// identity-stable in the parent (`useCallback([])` + functional
// setState) since a memo-skipped render would otherwise keep invoking a
// stale closure.
//
// Every remaining prop is either per-row (so a change genuinely concerns
// THIS row) or identity-stable across a preview switch. That is the whole
// point: opening a task must not re-render rows it doesn't touch.
//
// Two props exist purely to keep that property, and must NOT be replaced
// by the shared structures they're derived from:
//
//  * `isSelected` — previously the row compared the global
//    `useTM.currentPreview{TaskId,MilestoneId,Kind}` + `isTaskPreviewVisible`
//    and the parent's `pendingTaskId` / `pendingMilestoneId`. All six change
//    on every preview switch, so every row failed equality and re-rendered.
//    A single click flips them several times (pending set → debounced real
//    setter → pending clear), so an N-row table paid N full row renders
//    three times over per click.
//
//  * `hasChildren` — previously the `childrenByParent` Map, compared by
//    reference. It is rebuilt whenever `useTM.allTasks` identity changes,
//    and opening a task changes that identity (see the preview→row mirror
//    in useTaskManagement), so this alone re-rendered every row per click
//    even when the selection comparison was satisfied.
//
// `task` is compared by reference: useTaskManagement replaces a task via
// `next[existingIdx] = nextRow` with a fresh object, so any real content
// change produces a new reference. `columnsWithWidths` is memoized in
// DraggableTaskTable for the same reason.
// Exported for direct unit testing — see TaskRowSelectionMemo.test.ts.
// The row is far too heavy to assert this invariant by rendering N of
// them, and the comparator IS the invariant.
export const draggableTaskRowPropsAreEqual = (
    prev: DraggableTaskRowProps,
    next: DraggableTaskRowProps
): boolean =>
    prev.task === next.task &&
    prev.index === next.index &&
    prev.columns === next.columns &&
    prev.mode === next.mode &&
    prev.depth === next.depth &&
    prev.myself.userId === next.myself.userId &&
    prev.teamMembers === next.teamMembers &&
    prev.expandedRows === next.expandedRows &&
    prev.hasChildren === next.hasChildren &&
    prev.sprintNamesById === next.sprintNamesById &&
    prev.isSelected === next.isSelected &&
    prev.projectTags === next.projectTags &&
    prev.customFieldDefs === next.customFieldDefs &&
    (prev.isGhost ?? false) === (next.isGhost ?? false) &&
    // A reparent (drag-to-nest) moves a row to a different root, so its
    // family attribute must be re-rendered or the hover dimming would keep
    // grouping it with its previous root.
    prev.familyKey === next.familyKey;
