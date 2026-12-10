import { useState } from "react";
import {
    Box,
    Button,
    Checkbox,
    Chip,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormHelperText,
    Modal,
    ModalClose,
    ModalDialog,
    Option,
    Radio,
    RadioGroup,
    Select,
    Typography,
} from "@mui/joy";

import { useTranslation } from "../../../../i18n";
import type { ProjectStatusDef } from "../../../../types/tasks";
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

/** What Customize can pick from. A list that is null is not offered (the host has none). */
export type PmFilterChoices = {
    /** The project's statuses. Its own (not the built-in ones) are listed beside the categories. */
    statuses: readonly ProjectStatusDef[];
    tags: readonly string[];
    members: readonly { id: string; name: string }[];
    milestones: readonly { id: number; title: string }[] | null;
    sprints: readonly { id: number; name: string }[] | null;
};

type Props = {
    state: PmFilterState;
    choices: PmFilterChoices;
    onApply: (next: PmFilterState) => void;
    onClose: () => void;
};

const toggle = <T,>(list: readonly T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

const ToggleChip = ({
    selected,
    onClick,
    children,
}: {
    selected: boolean;
    onClick: () => void;
    children: React.ReactNode;
}) => (
    <Chip
        color={selected ? "primary" : "neutral"}
        size="md"
        slotProps={{ action: { "aria-pressed": selected } }}
        variant={selected ? "solid" : "outlined"}
        onClick={onClick}
    >
        {children}
    </Chip>
);

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <Box component="section" sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
        <Typography level="title-sm">{title}</Typography>
        {children}
    </Box>
);

/**
 * "Customize": the project chat's card filter with every dimension the task table has (MIP-3053).
 * Opened from the filter menu by the few who want it; the presets cover everyone else. A group
 * left empty keeps everything in it. Mounted only while open, so each opening starts from the
 * current choice.
 */
export const PmFilterPanel = ({ state, choices, onApply, onClose }: Props) => {
    const { t } = useTranslation();
    const words = t.chat.pmFilter.panel;
    const [draft, setDraft] = useState<PmCustomFilter>(() => filterOfState(state));
    const patch = (change: Partial<PmCustomFilter>) => setDraft((d) => ({ ...d, ...change }));

    const rolesMissing = draft.involvement === "me" && draft.roles.length === 0;
    const customStatuses = choices.statuses.filter((s) => !s.isArchived && !s.isDefault);

    const statusLabels = predefinedStatusFilters.filter((f) => f.label !== "All");
    const priorityLabels = predefinedPriorityFilters.filter((f) => f.label !== "All");
    const nameOf = (f: { label: string; labelKey?: keyof typeof t.tasks.filters }) =>
        f.labelKey ? t.tasks.filters[f.labelKey] : f.label;

    const keysToValues = (keys: readonly (string | number)[]) => keys.map(String);
    const valuesToKeys = (values: readonly string[]): ("none" | number)[] =>
        values.map((v) => (v === "none" ? "none" : Number(v)));

    return (
        <Modal open onClose={onClose}>
            <ModalDialog
                aria-labelledby="pm-filter-panel-title"
                sx={{ maxHeight: "90vh", maxWidth: 560, overflow: "auto", width: "92vw" }}
            >
                <ModalClose />
                <DialogTitle id="pm-filter-panel-title">{words.title}</DialogTitle>
                <DialogContent sx={{ gap: 2, overflowX: "hidden" }}>
                    <Typography level="body-sm" sx={{ color: "text.tertiary" }}>
                        {words.hint}
                    </Typography>

                    <Group title={words.show}>
                        <RadioGroup
                            value={draft.involvement}
                            onChange={(e) =>
                                patch({ involvement: e.target.value === "me" ? "me" : "anyone" })
                            }
                        >
                            <Radio label={words.anyone} value="anyone" />
                            <Radio label={words.me} value="me" />
                        </RadioGroup>
                        {draft.involvement === "me" && (
                            <Box
                                sx={{ display: "flex", flexDirection: "column", gap: 0.5, pl: 3 }}
                            >
                                <Typography level="body-xs">{words.roles}</Typography>
                                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
                                    {PM_ROLES.map((role: PmRole) => (
                                        <Checkbox
                                            key={role}
                                            checked={draft.roles.includes(role)}
                                            label={words.role[role]}
                                            size="sm"
                                            onChange={() =>
                                                patch({ roles: toggle(draft.roles, role) })
                                            }
                                        />
                                    ))}
                                </Box>
                                {rolesMissing && (
                                    <FormHelperText sx={{ color: "danger.plainColor" }}>
                                        {words.rolesNeeded}
                                    </FormHelperText>
                                )}
                            </Box>
                        )}
                    </Group>

                    <Group title={words.status}>
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                            {statusLabels.map((f) => (
                                <ToggleChip
                                    key={f.label}
                                    selected={draft.status.includes(f.label)}
                                    onClick={() =>
                                        patch({ status: toggle(draft.status, f.label) })
                                    }
                                >
                                    {nameOf(f)}
                                </ToggleChip>
                            ))}
                        </Box>
                        {customStatuses.length > 0 && (
                            <>
                                <Typography level="body-xs" sx={{ color: "text.tertiary" }}>
                                    {words.projectStatuses}
                                </Typography>
                                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                                    {customStatuses.map((s) => (
                                        <ToggleChip
                                            key={s.statusId}
                                            selected={draft.statusIds.includes(s.statusId)}
                                            onClick={() =>
                                                patch({
                                                    statusIds: toggle(draft.statusIds, s.statusId),
                                                })
                                            }
                                        >
                                            {s.name}
                                        </ToggleChip>
                                    ))}
                                </Box>
                            </>
                        )}
                    </Group>

                    <Group title={words.priority}>
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                            {priorityLabels.map((f) => (
                                <ToggleChip
                                    key={f.label}
                                    selected={draft.priorities.includes(f.label)}
                                    onClick={() =>
                                        patch({ priorities: toggle(draft.priorities, f.label) })
                                    }
                                >
                                    {nameOf(f)}
                                </ToggleChip>
                            ))}
                        </Box>
                    </Group>

                    {choices.tags.length > 0 && (
                        <Group title={words.tags}>
                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                                {choices.tags.map((name) => (
                                    <ToggleChip
                                        key={name}
                                        selected={draft.tags.includes(name)}
                                        onClick={() => patch({ tags: toggle(draft.tags, name) })}
                                    >
                                        {name}
                                    </ToggleChip>
                                ))}
                            </Box>
                        </Group>
                    )}

                    <Group title={words.assignee}>
                        <Select
                            placeholder={words.anyOption}
                            size="sm"
                            slotProps={{ listbox: { sx: { maxHeight: 280 } } }}
                            value={draft.memberKeys}
                            multiple
                            onChange={(_, values) => patch({ memberKeys: values })}
                        >
                            <Option value={MEMBER_NONE}>{words.noAssignee}</Option>
                            {choices.members.map((m) => (
                                <Option key={m.id} value={m.id}>
                                    {m.name}
                                </Option>
                            ))}
                        </Select>
                    </Group>

                    {choices.milestones && (
                        <Group title={words.milestone}>
                            <Select
                                placeholder={words.anyOption}
                                size="sm"
                                slotProps={{ listbox: { sx: { maxHeight: 280 } } }}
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
                                placeholder={words.anyOption}
                                size="sm"
                                slotProps={{ listbox: { sx: { maxHeight: 280 } } }}
                                value={keysToValues(draft.sprintKeys)}
                                multiple
                                onChange={(_, values) =>
                                    patch({ sprintKeys: valuesToKeys(values) })
                                }
                            >
                                <Option value="none">{words.noSprint}</Option>
                                {choices.sprints.map((s) => (
                                    <Option key={s.id} value={String(s.id)}>
                                        {s.name}
                                    </Option>
                                ))}
                            </Select>
                        </Group>
                    )}
                </DialogContent>
                {/* Joy lays actions out in reverse by default; Reset is on the left, Cancel and Apply on the right. */}
                <DialogActions sx={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Button
                        color="neutral"
                        variant="plain"
                        onClick={() => setDraft(emptyCustomFilter())}
                    >
                        {words.reset}
                    </Button>
                    <Box sx={{ display: "flex", gap: 1 }}>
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
                    </Box>
                </DialogActions>
            </ModalDialog>
        </Modal>
    );
};
