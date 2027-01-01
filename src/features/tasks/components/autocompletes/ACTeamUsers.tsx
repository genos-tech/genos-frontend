import { useEffect, useMemo } from "react";
import { AutocompleteOption, Box, ListItemContent, Stack, Typography } from "@mui/joy";
import Autocomplete from "@mui/joy/Autocomplete";
import { Socket } from "socket.io-client";

import { resolveDisplayName } from "../../../../components/ui/avatars/avatarContextHelpers";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { AssigneeScope, useAssigneeOptions } from "../../../../hooks/tasks/useAssigneeOptions";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { UserProps } from "../../../../types/admin";
import { TaskProps } from "../../../../types/tasks";
import { personFilterOptions, personLabel } from "../../../../utils/personLabel";
import { firstOutsideSx, useAssignOrAsk } from "../assignee/assignOrAsk";
import { OutsideAssigneeNote, OutsideMark } from "../assignee/outsider";
import { PickerField, pickerInputProps } from "./pickerField";

type ACTeamUsersProps = {
    myself: UserProps;
    // Only passed on to the avatars, which no longer read it.
    setMyself?: (value: UserProps) => void;
    // Nullable so the assignee field can be empty / cleared, and so the
    // reporter field can show a reporter whose account is gone.
    initialUser: UserProps | null;
    taskContent: TaskProps;
    setTaskContent: (value: TaskProps) => void;
    setUser: (value: UserProps | null) => void;
    isOpenTeamMembersList: boolean;
    setIsOpenTeamMembersList: (value: boolean) => void;
    isAssignee: boolean;
    setTaskUpdated?: (value: boolean) => void;
    useTEM: Pick<TeamManagementState, "teamMembers" | "teamMemberProfiles">;
    socket?: Socket | null;
    useCM?: ChatManagementState;
    useUISM?: UIStateManagementState;
    /** What the empty field says, when not "Unassigned". */
    placeholder?: string;
    field?: PickerField;
    disabled?: boolean;
    /** Makes this an ASSIGNEE field of one project (MIP-4177): people outside it are marked,
     *  and picking one asks to add them first. Not for the reporter or a rule's values. */
    assigneeScope?: AssigneeScope;
};
export const ACTeamUsers = (props: ACTeamUsersProps) => {
    const {
        myself,
        setMyself,
        initialUser,
        taskContent,
        setTaskContent,
        setUser,
        isOpenTeamMembersList,
        setIsOpenTeamMembersList,
        isAssignee,
        setTaskUpdated,
        useTEM,
        socket,
        useCM,
        useUISM,
        placeholder,
        field,
        disabled,
        assigneeScope,
    } = props;

    const { t } = useTranslation(withTasks);
    const youSuffix = t.tasks.autocomplete.youSuffix;

    // The picker's selected value (`initialUser`) is `taskContent.assignee`/
    // `.reporter`, whose `userName` was cached when the task was saved.
    // Resolve it to the CURRENT name so a rename shows in the input; the
    // dropdown options already come from the live team list.
    const resolvedValue = useMemo(
        () =>
            initialUser
                ? {
                      ...initialUser,
                      userName: resolveDisplayName(
                          initialUser.userId,
                          initialUser.userName,
                          myself,
                          useTEM.teamMemberProfiles
                      ),
                  }
                : null,
        [initialUser, myself, useTEM.teamMemberProfiles]
    );

    // Self on top, then by name, as the mention menu has them; in a project, its people first.
    const assignees = useAssigneeOptions({
        scope: assigneeScope,
        teamMembers: useTEM.teamMembers,
        viewer: { userId: myself.userId, teamId: myself.teamId },
    });
    const { refresh } = assignees;
    const projectId = assigneeScope?.projectId;
    // Somebody already assigned: ask who is in the project, to mark them if they are not.
    const heldId = assigneeScope ? initialUser?.userId : undefined;
    useEffect(() => {
        if (heldId) refresh();
    }, [heldId, refresh]);
    const assignOrAsk = useAssignOrAsk(assignees, projectId, assigneeScope?.hostZIndex);
    // A yes comes later: write the task as it is THEN, and only if it is still the same one.
    const latest = useLatestRef({ taskContent, setTaskContent, setUser, setTaskUpdated });

    const picker = (
        <Autocomplete
            key={taskContent.id}
            disabled={disabled}
            error={field?.invalid}
            filterOptions={personFilterOptions}
            getOptionLabel={(option) => personLabel(option, myself.userId, youSuffix)}
            isOptionEqualToValue={(option, value) => option.userId === value.userId}
            loading={assignees.loading}
            loadingText={t.common.feedback.loading}
            noOptionsText={field?.noOptions}
            options={assignees.options}
            // Pass `null` through so an unassigned task renders an empty
            // picker (built-in placeholder), not a silent fallback to
            // `myself` that would mislead the user into thinking they
            // were the assignee.
            // A reporter field with nobody in it is a reporter whose account is gone.
            size="sm"
            slotProps={{ input: { dir: "auto", ...pickerInputProps(field) } }}
            sx={{ width: "100%" }}
            value={resolvedValue}
            placeholder={
                placeholder ??
                (isAssignee
                    ? t.tasks.messageTemplate.unassigned
                    : initialUser
                      ? undefined
                      : t.tasks.messageTemplate.deletedUser)
            }
            renderOption={(props, option) => {
                return (
                    <AutocompleteOption
                        {...props}
                        key={`ac-render-option-user-serach-${option.userName}-${option.userId}`}
                        sx={firstOutsideSx(option.userId === assignees.firstOutsideId)}
                    >
                        <ListItemContent sx={{ fontSize: "sm" }}>
                            <Stack direction="row" spacing={1}>
                                <AvatarWithStatus
                                    key={`ac-render-option-user-search-avatar-${option.userName}-${option.userId}`}
                                    avatarUser={useTEM.teamMemberProfiles[option.userId]}
                                    isYou={option.userId === myself.userId}
                                    myself={myself}
                                    setMyself={setMyself}
                                    showPulseDot={false}
                                    socket={socket}
                                    useCM={useCM}
                                    useUISM={useUISM}
                                />
                                <Box sx={{ pt: 0.5, pl: 1, minWidth: 0 }}>
                                    <Typography level="body-md">
                                        {personLabel(option, myself.userId, youSuffix)}
                                    </Typography>
                                    {assignees.isOutside(option.userId) && <OutsideMark />}
                                </Box>
                            </Stack>
                        </ListItemContent>
                    </AutocompleteOption>
                );
            }}
            onChange={(event, value) => {
                // Assignee accepts null (clear → "Unassigned").
                // Reporter must always have a value, so swallow the
                // null event for the reporter case (the Autocomplete's
                // clear button still renders, but clicking it leaves
                // the previous reporter in place).
                if (isAssignee) {
                    const pickedFor = taskContent.id;
                    assignOrAsk(value, (assignee) => {
                        const now = latest.current;
                        if (now.taskContent.id !== pickedFor) return;
                        now.setTaskContent({ ...now.taskContent, assignee });
                        now.setUser(assignee);
                        now.setTaskUpdated?.(true);
                    });
                } else if (value !== null) {
                    setTaskContent({
                        ...taskContent,
                        reporter: value,
                    });
                    setUser(value);
                    if (setTaskUpdated) {
                        setTaskUpdated(true);
                    }
                }
            }}
            onOpen={() => {
                refresh();
                setIsOpenTeamMembersList(!isOpenTeamMembersList);
            }}
        />
    );
    if (!assigneeScope) return picker;
    return (
        <Box sx={{ width: "100%", minWidth: 0 }}>
            {picker}
            <OutsideAssigneeNote
                assignees={assignees}
                disabled={disabled}
                hostZIndex={assigneeScope.hostZIndex}
                person={resolvedValue}
                projectId={projectId}
            />
        </Box>
    );
};
