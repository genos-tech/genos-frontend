import { useMemo, useState } from "react";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import {
    AutocompleteOption,
    Box,
    Button,
    Chip,
    FormHelperText,
    ListItemContent,
    ListItemDecorator,
    Option,
    Select,
    Typography,
} from "@mui/joy";
import Autocomplete from "@mui/joy/Autocomplete";

import { useNoteModalHostZIndex } from "../../../../components/modals/noteModalHostZIndex";
import { UserAvatar } from "../../../../components/ui/avatars/UserAvatar";
import { SegmentedChips } from "../../../../components/ui/dashboard/SegmentedChips";
import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../../../i18n";
import type { ProjectStatusDef } from "../../../../types/tasks";
import {
    isSameMember,
    memberOptionLabel,
    renderMemberOption,
    type MemberOption,
} from "../../../tasks/components/autocompletes/MemberPickerParts";
import { MilestoneFlag } from "../../../tasks/components/card";
import { PriorityIcon } from "../../../tasks/components/meta/PriorityIcon";
import { StatusLabel } from "../../../tasks/components/meta/StatusLabel";
import { Tag } from "../../../tasks/components/meta/Tag";
import { ToneLabel } from "../../../tasks/components/meta/ToneLabel";
import {
    predefinedPriorityFilters,
    predefinedStatusFilters,
} from "../../../tasks/types/TaskTableTypes";
import { MEMBER_NONE } from "../../../tasks/utils/taskRowFilter";
import {
    emptyCustomFilter,
    filterOfState,
    PM_ROLES,
    PmCustomFilter,
    PmFilterState,
    PmRole,
    stateOfFilter,
} from "../../utils/pmCardFilter";
import { ChoiceChip } from "./ChoiceChip";

/** What Customize can pick from. A list that is null is not offered (the host has none). */
export type PmFilterChoices = {
    /** The project's statuses. Its own (not the built-in ones) are listed beside the categories. */
    statuses: readonly ProjectStatusDef[];
    /** The project's tags, each with the color a person gave it. */
    tags: readonly { name: string; color: string }[];
    members: readonly { id: string; name: string }[];
    milestones: readonly { id: number; title: string }[] | null;
    sprints: readonly { id: number; name: string; startDate: string; endDate: string }[] | null;
};

type Props = {
    state: PmFilterState;
    choices: PmFilterChoices;
    onApply: (next: PmFilterState) => void;
    onClose: () => void;
};

const toggle = <T,>(list: readonly T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <Box component="section" sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
        <Typography level="title-sm">{title}</Typography>
        {children}
    </Box>
);

const Chips = ({ children }: { children: React.ReactNode }) => (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>{children}</Box>
);

/** A multi-select chip row's closed value: the picks as chips, as the task pickers show them. */
const renderPicks = (selected: { value: unknown; label: React.ReactNode }[]) => (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
        {selected.map((o) => (
            <Chip key={String(o.value)} size="sm" variant="soft">
                {o.label}
            </Chip>
        ))}
    </Box>
);

const renderPerson = renderMemberOption<MemberOption>();

/**
 * "Customize": the project chat's card filter with every dimension the task table has (MIP-3053).
 * Opened from the filter menu by the few who want it; the presets cover everyone else. A group
 * left empty keeps everything in it. Mounted only while open, so each opening starts from the
 * current choice.
 *
 * Built from what the rest of the app already draws, so a status, a priority, a tag and a person
 * look here as they do on the Task Stats page and in the task filter: `StatusLabel`,
 * `PriorityIcon` and `Tag` inside one toggle chip (`ChoiceChip`), `SegmentedChips` for the one
 * either/or, an `Autocomplete` with `UserAvatar` for people, and the header's `Select` for
 * milestones and sprints.
 */
export const PmFilterPanel = ({ state, choices, onApply, onClose }: Props) => {
    const { t } = useTranslation();
    const words = t.chat.pmFilter.panel;
    // The chat can be shown in a preview dialog: sit above whatever opened this.
    const hostZIndex = useNoteModalHostZIndex();
    const [draft, setDraft] = useState<PmCustomFilter>(() => filterOfState(state));
    const patch = (change: Partial<PmCustomFilter>) => setDraft((d) => ({ ...d, ...change }));

    const rolesMissing = draft.involvement === "me" && draft.roles.length === 0;
    const customStatuses = choices.statuses.filter((s) => !s.isArchived && !s.isDefault);

    const statusNames = predefinedStatusFilters.filter((f) => f.label !== "All");
    const priorityNames = predefinedPriorityFilters.filter((f) => f.label !== "All");

    const people = useMemo<MemberOption[]>(
        () => [{ id: MEMBER_NONE, name: words.noAssignee }, ...choices.members],
        [choices.members, words.noAssignee]
    );
    const pickedPeople = people.filter((p) => draft.memberKeys.includes(p.id));

    const keysToValues = (keys: readonly (string | number)[]) => keys.map(String);
    const valuesToKeys = (values: readonly string[]): ("none" | number)[] =>
        values.map((v) => (v === "none" ? "none" : Number(v)));

    return (
        <ModalFrame
            description={words.hint}
            hostZIndex={hostZIndex}
            size="lg"
            title={words.title}
            actions={
                <>
                    <Button
                        color="neutral"
                        variant="plain"
                        onClick={() => setDraft(emptyCustomFilter())}
                    >
                        {words.reset}
                    </Button>
                    <Button color="neutral" variant="plain" onClick={onClose}>
                        {words.cancel}
                    </Button>
                    <Button
                        disabled={rolesMissing}
                        onClick={() => {
                            onApply(stateOfFilter(draft));
                            onClose();
                        }}
                    >
                        {words.apply}
                    </Button>
                </>
            }
            open
            ownsListboxPopups
            onClose={onClose}
        >
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <Group title={words.show}>
                    <SegmentedChips
                        ariaLabel={words.show}
                        value={draft.involvement}
                        options={[
                            { value: "anyone", label: words.anyone },
                            { value: "me", label: words.me },
                        ]}
                        onChange={(involvement) => patch({ involvement })}
                    />
                    {draft.involvement === "me" && (
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                            <Typography level="body-xs">{words.roles}</Typography>
                            <Chips>
                                {PM_ROLES.map((role: PmRole) => (
                                    <ChoiceChip
                                        key={role}
                                        selected={draft.roles.includes(role)}
                                        onClick={() => patch({ roles: toggle(draft.roles, role) })}
                                    >
                                        {words.role[role]}
                                    </ChoiceChip>
                                ))}
                            </Chips>
                            {rolesMissing && (
                                <FormHelperText sx={{ color: "danger.plainColor" }}>
                                    {words.rolesNeeded}
                                </FormHelperText>
                            )}
                        </Box>
                    )}
                </Group>

                <Group title={words.status}>
                    <Chips>
                        {statusNames.map((f) => (
                            <ChoiceChip
                                key={f.label}
                                selected={draft.status.includes(f.label)}
                                onClick={() => patch({ status: toggle(draft.status, f.label) })}
                            >
                                {f.label === "Expired" ? (
                                    <ToneLabel
                                        icon={<ScheduleRoundedIcon sx={{ fontSize: 12 }} />}
                                        tone="danger"
                                    >
                                        {t.tasks.filters.expired}
                                    </ToneLabel>
                                ) : (
                                    <StatusLabel status={f.label} />
                                )}
                            </ChoiceChip>
                        ))}
                    </Chips>
                    {customStatuses.length > 0 && (
                        <>
                            <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                                {words.projectStatuses}
                            </Typography>
                            <Chips>
                                {customStatuses.map((s) => (
                                    <ChoiceChip
                                        key={s.statusId}
                                        selected={draft.statusIds.includes(s.statusId)}
                                        onClick={() =>
                                            patch({
                                                statusIds: toggle(draft.statusIds, s.statusId),
                                            })
                                        }
                                    >
                                        <StatusLabel row={s} status={s.category} />
                                    </ChoiceChip>
                                ))}
                            </Chips>
                        </>
                    )}
                </Group>

                <Group title={words.priority}>
                    <Chips>
                        {priorityNames.map((f) => (
                            <ChoiceChip
                                key={f.label}
                                selected={draft.priorities.includes(f.label)}
                                onClick={() =>
                                    patch({ priorities: toggle(draft.priorities, f.label) })
                                }
                            >
                                <PriorityIcon priority={f.label} showLabel />
                            </ChoiceChip>
                        ))}
                    </Chips>
                </Group>

                {choices.tags.length > 0 && (
                    <Group title={words.tags}>
                        <Chips>
                            {choices.tags.map((tag) => (
                                <ChoiceChip
                                    key={tag.name}
                                    selected={draft.tags.includes(tag.name)}
                                    onClick={() => patch({ tags: toggle(draft.tags, tag.name) })}
                                >
                                    <Tag color={tag.color} label={tag.name} />
                                </ChoiceChip>
                            ))}
                        </Chips>
                    </Group>
                )}

                <Group title={words.assignee}>
                    <Autocomplete<MemberOption, true, false, false>
                        aria-label={words.assignee}
                        getOptionLabel={memberOptionLabel}
                        isOptionEqualToValue={isSameMember}
                        options={people}
                        placeholder={draft.memberKeys.length === 0 ? words.anyOption : ""}
                        size="sm"
                        sx={{ width: "100%" }}
                        value={pickedPeople}
                        renderOption={(props, o) =>
                            o.id === MEMBER_NONE ? (
                                <AutocompleteOption {...props} key={o.id}>
                                    <ListItemDecorator>
                                        <PersonOutlineRoundedIcon sx={{ fontSize: 22 }} />
                                    </ListItemDecorator>
                                    <ListItemContent sx={{ minWidth: 0 }}>
                                        <Typography
                                            level="body-sm"
                                            sx={{ fontWeight: 600 }}
                                            noWrap
                                        >
                                            {o.name}
                                        </Typography>
                                    </ListItemContent>
                                </AutocompleteOption>
                            ) : (
                                renderPerson(props, o)
                            )
                        }
                        renderTags={(value, getTagProps) =>
                            value.map((o, index) => {
                                const { key, ...tagProps } = getTagProps({ index });
                                return (
                                    <Chip
                                        key={key}
                                        {...tagProps}
                                        size="sm"
                                        variant="soft"
                                        startDecorator={
                                            o.id === MEMBER_NONE ? (
                                                <PersonOutlineRoundedIcon sx={{ fontSize: 18 }} />
                                            ) : (
                                                <UserAvatar
                                                    clickable={false}
                                                    showPulseDot={false}
                                                    size={18}
                                                    userId={o.id}
                                                />
                                            )
                                        }
                                    >
                                        <bdi className="g-bidi-island">{o.name}</bdi>
                                    </Chip>
                                );
                            })
                        }
                        multiple
                        onChange={(_, v) => patch({ memberKeys: v.map((o) => o.id) })}
                    />
                </Group>

                {choices.milestones && (
                    <Group title={words.milestone}>
                        <Select
                            aria-label={words.milestone}
                            indicator={<KeyboardArrowDownRoundedIcon />}
                            placeholder={words.anyOption}
                            renderValue={renderPicks}
                            size="sm"
                            slotProps={{ listbox: { sx: { maxHeight: 280 } } }}
                            startDecorator={<MilestoneFlag size={16} />}
                            value={keysToValues(draft.milestoneKeys)}
                            multiple
                            onChange={(_, values) =>
                                patch({ milestoneKeys: valuesToKeys(values) })
                            }
                        >
                            <Option value="none">{words.noMilestone}</Option>
                            {choices.milestones.map((m) => (
                                <Option key={m.id} value={String(m.id)}>
                                    {m.title}
                                </Option>
                            ))}
                        </Select>
                    </Group>
                )}

                {choices.sprints && (
                    <Group title={words.sprint}>
                        <Select
                            aria-label={words.sprint}
                            indicator={<KeyboardArrowDownRoundedIcon />}
                            placeholder={words.anyOption}
                            renderValue={renderPicks}
                            size="sm"
                            slotProps={{ listbox: { sx: { maxHeight: 280 } } }}
                            startDecorator={<CalendarMonthRoundedIcon sx={{ fontSize: 18 }} />}
                            value={keysToValues(draft.sprintKeys)}
                            multiple
                            onChange={(_, values) => patch({ sprintKeys: valuesToKeys(values) })}
                        >
                            <Option value="none">{words.noSprint}</Option>
                            {choices.sprints.map((s) => (
                                <Option key={s.id} value={String(s.id)}>
                                    {s.name} · {s.startDate} → {s.endDate}
                                </Option>
                            ))}
                        </Select>
                    </Group>
                )}
            </Box>
        </ModalFrame>
    );
};
