import { useEffect } from "react";

type NamedEditor = {
    domElement?: HTMLElement;
    onMount?: (callback: () => void) => (() => void) | void;
};

/**
 * Gives the box a person types into a name a screen reader can say (MIP-4136). BlockNote has no
 * prop for it, and its own `domAttributes` are read once when the editor is made, so a change of
 * language would not reach the name. Written on the element, again each time it is mounted.
 */
export const useEditorName = (editor: unknown, name: string) => {
    useEffect(() => {
        const named = editor as NamedEditor;
        const apply = () => named.domElement?.setAttribute("aria-label", name);
        apply();
        const stop = named.onMount?.(apply);
        return stop || undefined;
    }, [editor, name]);
};
