import { getFormattingToolbarItems } from "@blocknote/react";

import { GenosFileDownloadButton } from "./GenosFileDownloadButton";

/** BlockNote's own toolbar buttons, with our download button in the place of its one. */
export const genosToolbarItems = (
    ...args: Parameters<typeof getFormattingToolbarItems>
): ReturnType<typeof getFormattingToolbarItems> =>
    getFormattingToolbarItems(...args).map((item) =>
        item.key === "fileDownloadButton" ? (
            <GenosFileDownloadButton key={"fileDownloadButton"} />
        ) : (
            item
        )
    );
