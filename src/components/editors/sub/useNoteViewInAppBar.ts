import type { ThreadStore } from "@blocknote/core/comments";

import { useAppBar, useNoteInAppBar, type BarAction } from "../../../features/webPart/appBar";
import { useTranslation } from "../../../i18n";
import { useOpenThreadCount } from "./useOpenThreadCount";

type WrapState = {
    unwrapAll: boolean;
    setUnwrapAll: (value: boolean) => void;
    unwrapCode: boolean;
    setUnwrapCode: (value: boolean) => void;
};

/** The two wrap views as lines of the app's menu, in the words of the buttons they replace:
 *  what a tap will do. */
export const wrapViews = ({
    t,
    unwrapAll,
    setUnwrapAll,
    unwrapCode,
    setUnwrapCode,
}: WrapState & { t: ReturnType<typeof useTranslation>["t"] }): BarAction[] => [
    {
        id: "wrap",
        label: unwrapAll ? t.common.editor.wrapAll : t.common.editor.unwrapAll,
        icon: "wrap",
        onPress: () => setUnwrapAll(!unwrapAll),
    },
    {
        id: "code",
        label: unwrapCode ? t.common.editor.wrapCode : t.common.editor.unwrapCode,
        icon: "code",
        onPress: () => setUnwrapCode(!unwrapCode),
    },
];

type NoteView = WrapState & {
    /** Null when the note has no comments to show. */
    threadStore: ThreadStore | null | undefined;
    showComments: boolean;
    toggleComments: () => void;
};

/**
 * In the phone app the note's view controls are in the app's bar (MIP-3842): comments as a button
 * with the open count, wrapping as two lines of the menu. Returns true when the editor draws none
 * of them itself.
 */
export const useNoteViewInAppBar = (view: NoteView): boolean => {
    const { t } = useTranslation();
    const { inBar, shown } = useNoteInAppBar();
    const count = useOpenThreadCount(shown ? view.threadStore : null);
    useAppBar(
        // Before the note's own actions, so that comments is the first button.
        5,
        shown
            ? {
                  buttons: view.threadStore
                      ? [
                            {
                                id: "comments",
                                label: view.showComments
                                    ? t.common.editor.hideComments
                                    : t.common.editor.showComments,
                                icon: "comments",
                                ...(view.showComments
                                    ? { on: true }
                                    : count > 0 && { badge: count }),
                                onPress: view.toggleComments,
                            },
                        ]
                      : [],
              }
            : null
    );
    // The two views stand after the note's actions and before what deletes.
    useAppBar(
        20,
        shown
            ? {
                  menu: [wrapViews({ t, ...view })],
              }
            : null
    );
    return inBar;
};
