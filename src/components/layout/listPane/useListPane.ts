import { RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";

export type ListPaneSection = "chat" | "tasks" | "notes";

const hiddenKey = (section: ListPaneSection) => `genos.listPaneHidden.${section}`;
const widthKey = (section: ListPaneSection) => `genos.listPaneWidth.${section}`;

const read = (key: string): string | null => {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
};

const write = (key: string, value: string | null) => {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {
        // Private browsing: the choice lasts until the page closes.
    }
};

/**
 * Hides the list beside Chats, Tasks or Notes (MIP-240), remembered per section on this
 * device. The list keeps its `Panel`, collapsed to nothing: it stays mounted (the page beside
 * it reads what it loads) and the group's resize handles keep their places. The panel is
 * collapsible only while hidden, so dragging a handle does what it always did.
 *
 * `toggled` is true after a click, so the button that replaces the clicked one takes the
 * focus; a page load leaves the focus where it is.
 */
export const useListPane = (
    section: ListPaneSection,
    externalRef?: RefObject<ImperativePanelHandle | null>
) => {
    const ownRef = useRef<ImperativePanelHandle>(null);
    const ref = externalRef ?? ownRef;
    const [state, setState] = useState(() => ({
        hidden: read(hiddenKey(section)) === "1",
        toggled: false,
    }));
    // Read by `onResize`, which fires during a resize and before the next render.
    const hiddenRef = useRef(state.hidden);

    useEffect(() => {
        if (state.hidden) ref.current?.collapse?.();
    }, [state.hidden, ref]);

    const hide = useCallback(() => {
        const width = ref.current?.getSize?.();
        if (width) write(widthKey(section), String(width));
        write(hiddenKey(section), "1");
        hiddenRef.current = true;
        setState({ hidden: true, toggled: true });
    }, [section, ref]);

    const show = useCallback(() => {
        hiddenRef.current = false;
        write(hiddenKey(section), null);
        // While still collapsible, so the width can be set from nothing.
        ref.current?.expand?.();
        const width = Number(read(widthKey(section)));
        if (width > 0) ref.current?.resize?.(width);
        setState({ hidden: false, toggled: true });
    }, [section, ref]);

    const control = useMemo(
        () => ({ hidden: state.hidden, takeFocus: state.toggled && !state.hidden, hide }),
        [state.hidden, state.toggled, hide]
    );

    const panelProps = {
        ref,
        collapsible: state.hidden,
        collapsedSize: 0,
        className: state.hidden ? "gp-list-hidden" : undefined,
        // A saved layout can be restored while the list is hidden (another pane opened).
        onResize: (size: number) => {
            if (hiddenRef.current && size > 0) ref.current?.collapse?.();
        },
    };

    return { hidden: state.hidden, toggled: state.toggled, show, control, panelProps };
};
