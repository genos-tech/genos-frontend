import { blockHasType } from "@blocknote/core";
import {
    FileDownloadButton,
    useBlockNoteEditor,
    useComponentsContext,
    useDictionary,
    useEditorState,
} from "@blocknote/react";
import { RiDownload2Fill } from "react-icons/ri";

import { downloadFile, upgradeInsecureUrl } from "../../../utils/downloadUtils";
import { isProtectedMediaUrl } from "../../../utils/mediaAuth";

/**
 * The download button of a selected file block in a document. BlockNote's own opens the address
 * the editor shows the file from, which for one of our pictures is a copy held by this page. One
 * of our files is saved from its real address, with the session's token and under its name
 * (MIP-3744); any other keeps BlockNote's button.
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
    if (!block || !isProtectedMediaUrl(upgradeInsecureUrl(url))) return <FileDownloadButton />;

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
