import { useMemo } from "react";
import { AutocompleteOption, ListItemContent, Stack, Typography } from "@mui/joy";
import Autocomplete from "@mui/joy/Autocomplete";
import { Socket } from "socket.io-client";

import { resolveDisplayName } from "../../../../components/ui/avatars/avatarContextHelpers";
import { AvatarWithStatus } from "../../../../components/ui/avatars/avatarWithStatus";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import {
    AssigneeScope,
    useAssigneeOptions,
    useDropNonMemberAssignee,
} from "../../../../hooks/tasks/useAssigneeOptions";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { UserProps } from "../../../../types/admin";
import { TaskProps } from "../../../../types/tasks";
import { personFilterOptions, personLabel } from "../../../../utils/personLabel";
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
    /** Makes this an ASSIGNEE list of one project (MIP-4177): only its
     *  members and owner, plus the person in the field. Without it the whole
     *  team is offered (the reporter, and a rule's "assignee is" values). */
    assigneeScope?: AssigneeScope & {
        /** A task being created: a non-member in the field is taken off. */
        dropDisallowed?: boolean;
    };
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

    // Self on top, then alphabetical by userName — mirrors the
    // mention-menu ordering in `MentionMenuItems` so both pickers
    // present the same shape.
    const { options, loading, refresh, known, isMember } = useAssigneeOptions({
        scope: assigneeScope,
        teamMembers: useTEM.teamMembers,
        current: resolvedValue,
        viewer: { userId: myself.userId, teamId: myself.teamId },
    });
    useDropNonMemberAssignee({
        enabled: !!assigneeScope?.dropDisallowed,
        projectId: assigneeScope?.projectId,
        current: initialUser,
        known,
        refresh,
        isMember,
        drop: () => {
            setTaskContent({ ...taskContent, assignee: null });
            setUser(null);
        },
    });

    return (
        <Autocomplete
            key={taskContent.id}
            disabled={disabled}
            error={field?.invalid}
            filterOptions={personFilterOptions}
            getOptionLabel={(option) => personLabel(option, myself.userId, youSuffix)}
            isOptionEqualToValue={(option, value) => option.userId === value.userId}
            loading={loading}
            loadingText={t.common.feedback.loading}
            options={options}
            size="sm"
            // Pass `null` through so an unassigned task renders an empty
            // picker (built-in placeholder), not a silent fallback to
            // `myself` that would mislead the user into thinking they
            // were the assignee.
            // A reporter field with nobody in it is a reporter whose account is gone.
            slotProps={{ input: { dir: "auto", ...pickerInputProps(field) } }}
            sx={{ width: "100%" }}
            value={resolvedValue}
            noOptionsText={
                assigneeScope?.projectId != null
                    ? known
                        ? t.tasks.picker.assigneesProjectOnly
                        : t.tasks.picker.assigneesNotLoaded
                    : field?.noOptions
            }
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
                                <Typography level="body-md" sx={{ pt: 0.5, pl: 1 }}>
                                    {personLabel(option, myself.userId, youSuffix)}
                                </Typography>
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
                    setTaskContent({
                        ...taskContent,
                        assignee: value,
                    });
                    setUser(value);
                    if (setTaskUpdated) {
                        setTaskUpdated(true);
                    }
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
};
