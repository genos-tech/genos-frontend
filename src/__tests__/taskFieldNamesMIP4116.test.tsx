/**
 * MIP-4116: every field of a task has a name a screen reader can say. The panel (and the new-task
 * form, which is the same block) and the table's cell editors are mounted with their REAL pickers,
 * and each field is found by role and name. The values are filled in on purpose: a name that came
 * from the placeholder goes away with the first pick.
 */
import { DragDropContext, Droppable } from "@hello-pangea/dnd";
import { CssVarsProvider } from "@mui/joy/styles";
import { createTheme, THEME_ID, ThemeProvider } from "@mui/material/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { TaskMainBlock } from "../features/tasks/components/contents/base/TaskMainBlock";
import { DraggableTaskRow } from "../features/tasks/components/table/DraggableTaskRow";
import { QuickAddTaskRow } from "../features/tasks/components/table/QuickAddTaskRow";
import { defaultColumns } from "../features/tasks/components/table/tableColumns";
import { QuickAddRequiredFieldsPreferenceProvider } from "../hooks/common/useQuickAddRequiredFieldsPreference";
import type { TaskManagementState } from "../hooks/tasks/useTaskManagement";
import { enFull as en } from "../i18n/locales/en/full";
import type { UserProps } from "../types/admin";
import type { ProjectCustomFieldDef, TaskProps, TaskTableProps } from "../types/tasks";

const defs = vi.hoisted(() => [
    { fieldId: 1, fieldName: "Shipped on", fieldType: "date", options: [], sortOrder: 1 },
    { fieldId: 2, fieldName: "Ticket", fieldType: "text", options: [], sortOrder: 2 },
    {
        fieldId: 3,
        fieldName: "Area",
        fieldType: "tag",
        options: [{ id: "a", label: "Web", color: "#888" }],
        sortOrder: 3,
    },
    { fieldId: 4, fieldName: "Checker", fieldType: "member", options: [], sortOrder: 4 },
]);
vi.mock("../hooks/tasks/useProjectCustomFields", () => ({
    useProjectCustomFields: () => ({ fields: defs, canManage: false }),
}));
vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({ get: () => new Promise(() => {}) }),
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("../features/integrations/components/PrStatusCell", () => ({ PrStatusCell: () => null }));

afterEach(cleanup);

const me = { userId: "u1", userName: "Ken", userEmail: "k@x.test", teamId: "t1" } as UserProps;
const project = { projectId: 7, projectName: "P", isJoined: true, projectTags: [] };
const values = { "1": "2027-03-01", "2": "abc", "3": ["a"], "4": "u1" };

const task = {
    id: 42,
    rootTaskId: 42,
    parentTaskId: null,
    milestoneId: null,
    sprintId: null,
    title: "A task",
    project,
    assignee: me,
    reporter: me,
    collaborators: [me],
    startDate: "2027-02-01",
    dueDate: "2027-02-20",
    status: { status: "Open" },
    priority: { priority: "Normal" },
    effortLevel: { level: "Moderate" },
    tags: [{ tagName: "Web", tagColor: "#888" }],
    links: [],
    body: [],
    customFieldValues: values,
} as unknown as TaskProps;

const panel = (isMilestone: boolean) =>
    render(
        <MemoryRouter>
            <CssVarsProvider>
                <TaskMainBlock
                    assignee={me}
                    isMilestone={isMilestone}
                    isOpenProjectList={false}
                    isOpenTagList={false}
                    isOpenTeamMembersList={false}
                    isPreviewMode={true}
                    isSubTask={false}
                    myself={me}
                    projectTags={[]}
                    reporter={me}
                    setAssignee={vi.fn()}
                    setIsOpenProjectList={vi.fn()}
                    setIsOpenTagList={vi.fn()}
                    setIsOpenTeamMembersList={vi.fn()}
                    setMyself={vi.fn()}
                    setReporter={vi.fn()}
                    setTaskContent={vi.fn()}
                    socket={null}
                    taskContent={task}
                    useCM={{ allChats: [] } as never}
                    usePM={{ teamProjects: [project], currentProject: project } as never}
                    useSM={
                        {
                            projectMilestones: {},
                            projectSprints: {},
                            projectFolders: {},
                            loadFoldersForProject: vi.fn(),
                            loadMilestonesForProject: vi.fn(),
                            loadSprintsForProject: vi.fn(),
                        } as never
                    }
                    useTEM={{ teamMembers: [me], teamMemberProfiles: {} } as never}
                    useTM={{ taskDependencies: {}, taskFieldRules: null } as never}
                    useUISM={{} as never}
                    onDeleteTask={vi.fn()}
                />
            </CssVarsProvider>
        </MemoryRouter>
    );

const fields = en.tasks.fields;

describe("the fields of a task's panel", () => {
    it.each([fields.startDate, fields.dueDate, "Shipped on"])(
        "names the date field %s",
        (name) => {
            panel(false);
            const input = screen.getByLabelText(name, { selector: "input" }) as HTMLInputElement;
            expect(input.type).toBe("date");
        }
    );

    it("names the pickers and the text field beside them", () => {
        panel(false);
        for (const name of [
            fields.assignee,
            fields.reporter,
            fields.collaborators,
            fields.project,
            fields.tags,
            fields.milestone,
            "Area",
            "Checker",
        ]) {
            screen.getByRole("combobox", { name });
        }
        screen.getByRole("textbox", { name: "Ticket" });
    });

    it("names a milestone's sprint and folder", () => {
        panel(true);
        screen.getByRole("combobox", { name: fields.sprint });
        screen.getByRole("combobox", { name: fields.folder });
    });
});

const columns = [
    ...defaultColumns.filter((c) => !c.hidden),
    ...defs.map((d) => ({ field: `cf_${d.fieldId}`, headerName: d.fieldName, width: 100 })),
].map((c) => ({ ...c, width: c.width || 100 }));

const row = {
    id: "1",
    displayId: "PRJ-1",
    title: "Task 1",
    status: "Open",
    priority: "Normal",
    effortLevel: "Moderate",
    dueDate: "2027-02-20",
    assigneeId: "u1",
    parentTaskId: null,
    rootTaskId: 1,
    projectId: 1,
    tags: [{ tagName: "Web", tagColor: "#888" }],
    isMilestone: false,
    milestoneId: null,
    sprintId: null,
    customFieldValues: values,
} as unknown as TaskTableProps;

const tableRow = () =>
    render(
        <AvatarContextProvider
            value={{
                myself: me,
                setMyself: () => {},
                teamMemberProfiles: {},
                setTeamMemberProfiles: () => {},
                socket: null,
                useCM: {} as never,
                useUISM: {} as never,
            }}
        >
            <CssVarsProvider>
                <ThemeProvider theme={{ [THEME_ID]: createTheme() }}>
                    <DragDropContext onDragEnd={() => {}}>
                        <Droppable droppableId="t">
                            {(provided) => (
                                <div ref={provided.innerRef} {...provided.droppableProps}>
                                    <DraggableTaskRow
                                        columns={columns}
                                        customFieldDefs={defs as ProjectCustomFieldDef[]}
                                        depth={0}
                                        expandedRows={new Set()}
                                        hasChildren={false}
                                        index={0}
                                        isSelected={false}
                                        mode="light"
                                        myself={me}
                                        projectTags={[]}
                                        setMyself={vi.fn()}
                                        socket={null}
                                        task={row}
                                        teamMembers={[me]}
                                        toggleExpand={vi.fn()}
                                        useCM={{} as never}
                                        useTEM={{} as never}
                                        useTM={
                                            {
                                                isTaskPreviewVisible: false,
                                                currentPreviewTaskId: -1,
                                                currentPreviewMilestoneId: -1,
                                            } as unknown as TaskManagementState
                                        }
                                        useUISM={{} as never}
                                        onDeleteTask={vi.fn()}
                                        onOpenDiagram={vi.fn()}
                                        onQuickAddChild={vi.fn()}
                                        onRequestPreview={vi.fn()}
                                        onRowUpdate={vi.fn(async (t: TaskTableProps) => t)}
                                    />
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </DragDropContext>
                </ThemeProvider>
            </CssVarsProvider>
        </AvatarContextProvider>
    );

const col = en.tasks.table.columns;

describe("the cell editors of a table row", () => {
    it.each([
        ["status", "combobox", col.status],
        ["priority", "combobox", col.priority],
        ["effortLevel", "combobox", col.effortLevel],
        ["assigneeId", "combobox", col.assignee],
        ["tags", "combobox", col.tags],
        ["title", "textbox", col.title],
        ["cf_2", "textbox", "Ticket"],
        ["cf_3", "combobox", "Area"],
        ["cf_4", "combobox", "Checker"],
    ] as const)("names the editor of %s", (id, role, name) => {
        tableRow();
        const cell = document.querySelector<HTMLElement>(`[data-grid-col="${id}"]`)!;
        fireEvent.click(within(cell).getAllByRole("button").at(-1)!);
        within(cell).getByRole(role, { name });
    });

    it.each([
        ["dueDate", col.dueDate],
        ["cf_1", "Shipped on"],
    ])("names the date editor of %s", (id, name) => {
        tableRow();
        const cell = document.querySelector<HTMLElement>(`[data-grid-col="${id}"]`)!;
        fireEvent.click(within(cell).getAllByRole("button").at(-1)!);
        expect((within(cell).getByLabelText(name) as HTMLInputElement).type).toBe("date");
    });
});

describe("the quick-add row", () => {
    it("names each of its fields", () => {
        render(
            <CssVarsProvider>
                <QuickAddRequiredFieldsPreferenceProvider>
                    <QuickAddTaskRow
                        columns={defaultColumns}
                        creatorUserId="u1"
                        depth={1}
                        fieldRules={null}
                        mode="light"
                        parentTask={row}
                        projectTags={[]}
                        teamMembers={[me]}
                        onClose={vi.fn()}
                        onDirtyChange={vi.fn()}
                        onSubmit={vi.fn()}
                    />
                </QuickAddRequiredFieldsPreferenceProvider>
            </CssVarsProvider>
        );
        for (const name of [col.status, col.priority, col.effortLevel, col.assignee, col.tags]) {
            screen.getByRole("combobox", { name });
        }
        screen.getByRole("textbox", { name: col.title });
        expect((screen.getByLabelText(col.dueDate) as HTMLInputElement).type).toBe("date");
    });
});
