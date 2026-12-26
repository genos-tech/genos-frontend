import { SuggestionMenu } from "@blocknote/core/extensions";

import { useShortcut } from "../../../shortcuts";

/** An open `/`, `@`, `#` or `:` menu with no highlighted item ("No items found"). BlockNote's
 *  menu says both on the editor's element. */
const hasEmptyMenu = (editorElement: Element) => {
    const host = editorElement.closest('[aria-expanded="true"]');
    return host !== null && !host.hasAttribute("aria-activedescendant");
};

type Editor = {
    domElement?: Element;
    getExtension: (extension: typeof SuggestionMenu) => { closeMenu: () => void } | undefined;
};

/**
 * The send chord while a suggestion menu has nothing to pick (MIP-3759). An open menu takes every
 * Enter on the editor, the chord included, so such a message could not be sent. A menu that does
 * list something keeps the key: it picks the highlighted item.
 */
export const useSendPastEmptyMenu = (editor: Editor, send: () => void) => {
    useShortcut(
        "composer.send",
        (event) => {
            const element = editor.domElement;
            if (!element?.contains(event.target as Node) || !hasEmptyMenu(element)) return;
            event.preventDefault();
            event.stopPropagation();
            editor.getExtension(SuggestionMenu)?.closeMenu();
            send();
        },
        // The menu listens on the editor's element: this has to run before it.
        { capture: true }
    );
};
