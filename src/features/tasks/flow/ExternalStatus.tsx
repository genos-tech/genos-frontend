/** The status an item gets in the project a rule moves it to (MIP-2623). */
import { useProjectStatuses } from "../../../hooks/tasks/useProjectStatuses";
import { useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { statusRowOf } from "../automation/lookups";
import { StatusLabel } from "../components/meta/StatusLabel";
import type { StatusFlowNode } from "./buildStatusFlow";

export const ExternalStatus = ({ node }: { node: StatusFlowNode & { kind: "external" } }) => {
    const { t } = useTranslation(withTasks);
    const { statuses } = useProjectStatuses(
        node.status ? node.projectId : null,
        node.status?.customStatusId
    );
    if (!node.status) return <>{t.tasks.statusFlow.keepsStatus}</>;
    const row = statusRowOf(node.status, statuses);
    return row ? <StatusLabel row={row} status={row.category} /> : null;
};
