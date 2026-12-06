import { useState } from "react";
import { Box, Button } from "@mui/joy";

import { FabClearanceFooter } from "../../../../components/layout/FabClearanceFooter";
import { touchTargetSx } from "../../../../components/ui/touchTargets";
import { useTranslation } from "../../../../i18n";

export type TodoListContext = { hasOlder: boolean; loadMore: () => Promise<void> };

/** "Load more": the next page of older completed to-dos (MIP-2918). A failed read leaves the
 *  button to be pressed again. */
export const TodoLoadMore = ({ loadMore }: Pick<TodoListContext, "loadMore">) => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(false);
    const onClick = async () => {
        setLoading(true);
        try {
            await loadMore();
        } finally {
            setLoading(false);
        }
    };
    return (
        <Box sx={{ display: "flex", justifyContent: "center", py: 1.5 }}>
            <Button
                color="neutral"
                loading={loading}
                loadingPosition="start"
                size="sm"
                sx={touchTargetSx("&")}
                variant="outlined"
                onClick={() => void onClick()}
            >
                {t.chat.todoPane.loadMore}
            </Button>
        </Box>
    );
};

const ModalFooter = ({ context }: { context?: TodoListContext }) =>
    context?.hasOlder ? <TodoLoadMore loadMore={context.loadMore} /> : null;

const PageFooter = ({ context }: { context?: TodoListContext }) => (
    <>
        <ModalFooter context={context} />
        <FabClearanceFooter />
    </>
);

// Module-level, so Virtuoso's `components` stays stable.
export const TODO_MODAL_COMPONENTS = { Footer: ModalFooter };
export const TODO_PAGE_COMPONENTS = { Footer: PageFooter };
