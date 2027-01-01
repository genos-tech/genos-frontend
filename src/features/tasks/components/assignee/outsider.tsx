/** An assignee who is not in the project (MIP-4177): the mark, and the question before it. */
import { Box, Button, Typography } from "@mui/joy";

import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import { askToAddToProject } from "./addToProjectStore";
import { useHostZIndex, type Assignees, type Person } from "./assignOrAsk";

export const OutsideMark = () => {
    const { t } = useTranslation(withTasks);
    return (
        <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
            {t.tasks.outsider.mark}
        </Typography>
    );
};

/** Under the field, when the person in it is not in the project: says so, and how to fix it. */
export const OutsideAssigneeNote = ({
    assignees,
    projectId,
    person,
    disabled,
    hostZIndex: fieldZIndex,
}: {
    hostZIndex?: number;
    assignees: Pick<Assignees, "people" | "isOutside" | "isExternal">;
    projectId: number | null | undefined;
    person: Person | null;
    disabled?: boolean;
}) => {
    const { t } = useTranslation(withTasks);
    const hostZIndex = useHostZIndex(fieldZIndex);
    const { people, isOutside } = assignees;
    if (!person || !people || projectId == null || !isOutside(person.userId)) return null;
    return (
        <Box
            role="status"
            sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 1,
                mt: 0.25,
            }}
        >
            <Typography level="body-xs" sx={{ color: g.warning.text }}>
                {t.tasks.outsider.mark}
            </Typography>
            {assignees.isExternal(person.userId) ? null : people.mayAdd ? (
                !disabled && (
                    <Button
                        size="sm"
                        sx={{ minHeight: 24, px: 0.75, py: 0, fontSize: "xs" }}
                        variant="plain"
                        onClick={() =>
                            askToAddToProject({
                                projectId,
                                projectName: people.name,
                                person: { userId: person.userId, userName: person.userName },
                                mayAdd: true,
                                hostZIndex,
                            })
                        }
                    >
                        {t.tasks.outsider.addToProject}
                    </Button>
                )
            ) : (
                <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                    {t.tasks.outsider.cannotAddBody}
                </Typography>
            )}
        </Box>
    );
};
