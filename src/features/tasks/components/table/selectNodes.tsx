import { EffortLabel } from "../meta/EffortLabel";
import { PriorityIcon } from "../meta/PriorityIcon";
import { StatusLabel } from "../meta/StatusLabel";

/** The three option lists of the cell selects, as the quiet components. */
export const statusSelectNode = (status: string) => <StatusLabel status={status} />;
export const prioritySelectNode = (priority: string) => (
    <PriorityIcon priority={priority} showLabel />
);
export const effortSelectNode = (level: string) => <EffortLabel level={level} />;
