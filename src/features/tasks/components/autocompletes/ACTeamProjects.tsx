import { AutocompleteOption, Box } from "@mui/joy";
import Autocomplete from "@mui/joy/Autocomplete";

import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { ProjectManagementState } from "../../../../hooks/common/useProjectManagement";
import { g, type } from "../../../../theme/tokens";
import { ProjectProps, TaskProps } from "../../../../types/tasks";
import { projectRowSx } from "../../../admin/components/projectLabels/projectRow";
import { projectAvatarSrc } from "../../utils/projectAvatar";
import { ProjectIdentityDecorator, ProjectIdentityRow } from "../ProjectIdentityRow";
import { PickerField, pickerInputProps } from "./pickerField";

type ACTeamProjectsProps = {
    taskContent: TaskProps;
    setTaskContent: (value: TaskProps) => void;
    isOpenProjectList: boolean;
    setIsOpenProjectList: (value: boolean) => void;
    setTaskUpdated?: (value: boolean) => void;
    usePM: Pick<ProjectManagementState, "teamProjects" | "setCurrentProject">;
    /** Create-form mounts set this: milestone/sprint are project-scoped,
     * so switching the project invalidates the current picker selection —
     * and the parent/root ids the milestone picker derived from it. If
     * the stale ids ride into the finalize PUT the backend clears them
     * anyway (they belong to the old project), but the FORM would keep
     * showing them, and `addTask` would cache the stale milestoneId onto
     * the created row in IDB. Preview/edit mounts leave this off — there
     * the backend's move handler owns re-linking, an existing sub-task's
     * parent edge must survive a move, and the preview refetches after
     * the PUT. */
    resetMilestoneOnChange?: boolean;
    /** Chat list, used to resolve each project's avatar from its PM
     *  chat. Optional: without it the options still render, just with
     *  the generic project icon instead of the uploaded image. */
    useCM?: Pick<ChatManagementState, "allChats">;
    /** Read-only mount. Set for sub-tasks, whose project is their parent's
     *  — see `TaskMainBlock`, which owns that rule and explains it. */
    disabled?: boolean;
    /** What the field says with no project picked. */
    placeholder?: string;
    /** Why a project cannot be picked: it stays listed, with this under its name. */
    disabledReason?: (project: ProjectProps) => string | undefined;
    field?: PickerField;
    /** The clear button was pressed. Without it the pick stays, as a task keeps its project. */
    onClear?: () => void;
};
export const ACTeamProjects = (props: ACTeamProjectsProps) => {
    const {
        usePM,
        taskContent,
        setTaskContent,
        isOpenProjectList,
        setIsOpenProjectList,
        setTaskUpdated,
        resetMilestoneOnChange = false,
        useCM,
        disabled = false,
        placeholder,
        disabledReason,
        field,
        onClear,
    } = props;

    const selectedProject = taskContent.project?.projectId ? taskContent.project : undefined;
    // `taskContent.project` is a stub — `onChange` below writes only the
    // id and name onto the task, so reading the labels, lock or share
    // mark off it would blank them the instant a project is picked. The
    // team list is where the full record lives, and it's the same array
    // the options come from, so the closed field can't disagree with the
    // row the user just clicked.
    const selectedIdentity = selectedProject
        ? (usePM.teamProjects.find((p) => p.projectId === selectedProject.projectId) ??
          selectedProject)
        : undefined;

    return (
        <Autocomplete
            key={taskContent.id}
            disabled={disabled}
            error={field?.invalid}
            getOptionDisabled={(option) => Boolean(disabledReason?.(option))}
            // Still the plain name: this is what type-to-filter matches
            // on, and — the field being a text input — all the closed
            // state can display. The richer content below is presentation
            // only; `startDecorator` puts as much of it as fits back
            // beside the name once a project is picked.
            getOptionLabel={(option) => option.projectName}
            isOptionEqualToValue={(option, value) => option.projectId === value.projectId}
            noOptionsText={field?.noOptions}
            options={usePM.teamProjects}
            placeholder={placeholder}
            size="sm"
            slotProps={{ input: pickerInputProps(field) }}
            sx={{ width: "100%" }}
            // `null` keeps an empty field controlled.
            value={selectedProject ?? (placeholder ? null : undefined)}
            renderOption={(optionProps, option) => (
                // Joy's own option component, NOT a bespoke <li>: it
                // brings the padding, hover, focus and selected states
                // that make these rows look like the `Option`s in a Joy
                // Select (e.g. the dashboard's project picker). A plain
                // <li> renders unstyled — cramped, with no hover
                // feedback. It also consumes Joy's internal `ownerState`,
                // so no `stripOwnerState` is needed here.
                <AutocompleteOption
                    {...optionProps}
                    key={option.projectId}
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        minWidth: 0,
                        ...projectRowSx,
                    }}
                >
                    <ProjectIdentityRow
                        avatarSrc={projectAvatarSrc(option.projectId, useCM?.allChats)}
                        maxLabels={2}
                        project={option}
                    />
                    {disabledReason?.(option) && (
                        <Box component="span" sx={{ ...type("body-xs"), color: g.text.tertiary }}>
                            {disabledReason(option)}
                        </Box>
                    )}
                </AutocompleteOption>
            )}
            startDecorator={
                // Only the option LABEL — a bare name — can live inside
                // the closed field's <input>, so the avatar and markers
                // ride alongside it here. Omitted entirely while empty,
                // rather than rendered blank: Joy still lays out the
                // decorator slot's gap around an empty child.
                selectedIdentity ? (
                    <ProjectIdentityDecorator
                        avatarSrc={projectAvatarSrc(selectedIdentity.projectId, useCM?.allChats)}
                        project={selectedIdentity}
                    />
                ) : undefined
            }
            onOpen={() => setIsOpenProjectList(!isOpenProjectList)}
            onChange={(event, value) => {
                if (value === null) onClear?.();
                else {
                    const isActualChange = value.projectId !== taskContent.project?.projectId;
                    setTaskContent({
                        ...taskContent,
                        project: {
                            projectId: value.projectId,
                            projectName: value.projectName,
                            projectTags: [],
                            systemUserId: value.systemUserId,
                        },
                        tags: [],
                        ...(resetMilestoneOnChange && isActualChange
                            ? {
                                  milestoneId: null,
                                  sprintId: null,
                                  parentTaskId: null,
                                  rootTaskId: null,
                              }
                            : {}),
                    });
                    if (value.projectId) {
                        usePM.setCurrentProject({
                            projectId: value.projectId,
                            projectName: value.projectName,
                            projectTags: [],
                            systemUserId: value.systemUserId,
                        });
                    } else {
                        console.error("Failed to set the current project");
                    }
                    if (setTaskUpdated) {
                        setTaskUpdated(true);
                    }
                }
            }}
        />
    );
};
