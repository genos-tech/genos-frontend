import AutorenewIcon from "@mui/icons-material/Autorenew";
import BlockIcon from "@mui/icons-material/Block";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import DoNotDisturbOnOutlinedIcon from "@mui/icons-material/DoNotDisturbOnOutlined";
import HighlightOffIcon from "@mui/icons-material/HighlightOff";
import PendingIcon from "@mui/icons-material/Pending";

import { statusSolid } from "../../meta/taskTone";

// Status options for dropdown. `label` doubles as a fallback for the
// rendered display string; the actual UI looks up the label by
// `t.tasks.filters[labelKey]` at render time (see DraggableTaskRow).
export const statusOptions = [
    {
        label: "Open",
        labelKey: "open" as const,
        value: "Open",
        ...statusSolid("Open"),
        icon: <CheckCircleOutlineIcon style={{ color: statusSolid("Open").textColor }} />,
    },
    {
        label: "WIP",
        labelKey: "wip" as const,
        value: "WIP",
        ...statusSolid("WIP"),
        icon: <AutorenewIcon style={{ color: statusSolid("WIP").textColor }} />,
    },
    {
        label: "Blocked",
        labelKey: "blocked" as const,
        value: "Blocked",
        ...statusSolid("Blocked"),
        icon: <BlockIcon style={{ color: statusSolid("Blocked").textColor }} />,
    },
    {
        label: "Pending",
        labelKey: "pending" as const,
        value: "Pending",
        ...statusSolid("Pending"),
        icon: <PendingIcon style={{ color: statusSolid("Pending").textColor }} />,
    },
    {
        label: "Closed",
        labelKey: "closed" as const,
        value: "Closed",
        ...statusSolid("Closed"),
        icon: <CheckCircleOutlineIcon style={{ color: statusSolid("Closed").textColor }} />,
    },
    {
        label: "Rejected",
        labelKey: "rejected" as const,
        value: "Rejected",
        ...statusSolid("Rejected"),
        icon: <DoNotDisturbOnOutlinedIcon style={{ color: statusSolid("Rejected").textColor }} />,
    },
    {
        label: "Deleted",
        labelKey: "deleted" as const,
        value: "Deleted",
        ...statusSolid("Deleted"),
        icon: <HighlightOffIcon style={{ color: statusSolid("Deleted").textColor }} />,
    },
];
