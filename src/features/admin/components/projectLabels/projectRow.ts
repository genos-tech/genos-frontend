/**
 * A one-line row that shows a project (icon, labels, name) spreads this on its flex box. When the
 * row is narrow (the task sidebar), each label chip becomes a dot of its colour, so the chip
 * gives way before the project's name (MIP-3241). The tooltip and screen readers keep the names.
 */
export const projectRowSx = {
    containerType: "inline-size",
    containerName: "project-row",
} as const;

export const PROJECT_ROW_NARROW = "@container project-row (max-width: 239px)";
