import { useState, type ReactNode } from "react";
import { useEditorSelectionChange } from "@blocknote/react";

import { useIsPhoneEditor } from "../../../hooks/common/useIsMobile";

type Props = {
    editor: Parameters<typeof useEditorSelectionChange>[1];
    children: ReactNode;
};

/**
 * The block handle of the note editor on a phone (MIP-2928). A touch screen cannot hover, and the
 * handle's gutter takes a fifth of the width, so there the gutter is halved and the handle is only
 * drawn while the editor holds a caret or a selection (BlockNote itself hides it while text is highlighted),
 * with both the add-block "+" and the drag handle, stacked in the narrow gutter. Everywhere wider it is the plain
 * hover handle: this renders its children untouched.
 */
export const PhoneSelectionSideMenu = ({ editor, children }: Props) => {
    const phone = useIsPhoneEditor();
    // Mounted by BlockNote when a block is hovered or tapped, so the first answer is read now.
    const [selected, setSelected] = useState(() => editor?.isFocused() ?? false);
    useEditorSelectionChange(() => {
        // A caret or a selection in the editor: the block it is in is "selected". Until the member
        // taps into the note there is no handle on any block.
        setSelected(editor?.isFocused() ?? false);
    }, editor);
    if (phone && !selected) return null;
    // The menu is drawn in a body-level popover, outside the note's own box: a wrapper with no box of
    // its own is the handle the phone CSS uses to stack the add-block "+" above the drag handle.
    return (
        <div className="bn-note-side-menu-phone" style={{ display: "contents" }}>
            {children}
        </div>
    );
};
