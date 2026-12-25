import { blockHasType } from "@blocknote/core";
import {
    useBlockNoteEditor,
    useComponentsContext,
    useDictionary,
    useEditorState,
} from "@blocknote/react";
import { RiDownload2Fill } from "react-icons/ri";

import { downloadFile } from "../../../utils/downloadUtils";

/**
 * The download button of a selected file block, in every editor. It saves the file under its
 * name (`downloadFile`, from the block's real address, with the session's token for our own
 * files), whatever its type: a file is never opened as a page. Use this in place of BlockNote's
 * `FileDownloadButton`.
 */
export const GenosFileDownloadButton = () => {
    const dict = useDictionary();
    const Components = useComponentsContext()!;
    const editor = useBlockNoteEditor();

    const block = useEditorState({
        editor,
        selector: ({ editor }) => {
            const selected = editor.getSelection()?.blocks || [
                editor.getTextCursorPosition().block,
            ];
            const only = selected.length === 1 ? selected[0] : undefined;
            return only && blockHasType(only, editor, only.type, { url: "string" })
                ? only
                : undefined;
        },
    });

    const url = String((block?.props as { url?: string } | undefined)?.url ?? "");
    if (!block || !url) return null;

    const tooltips = dict.formatting_toolbar.file_download.tooltip;
    const label = tooltips[block.type] || tooltips["file"];
    const name = (block.props as { name?: string }).name;

    return (
        <Components.FormattingToolbar.Button
            className="bn-button"
            icon={<RiDownload2Fill />}
            label={label}
            mainTooltip={label}
            onClick={() => {
                editor.focus();
                void downloadFile(url, name || undefined);
            }}
        />
    );
};
