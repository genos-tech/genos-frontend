import { createElement, type ComponentProps } from "react";

import { preloadableLazy } from "../../utils/preloadableLazy";
import { SkeletonRows } from "../ui/feedback/Skeleton";
import { DialogLoadFailed } from "../ui/modal/DialogLoadFailed";
import type { MentionGroupEditor } from "./MentionGroupEditor";

/** The inside of the @group dialog; its frame opens at once either way. */
export const MentionGroupEditorBody = preloadableLazy<ComponentProps<typeof MentionGroupEditor>>(
    () => import("./MentionGroupEditor").then((m) => m.MentionGroupEditor),
    () => createElement(SkeletonRows, { count: 3 }),
    // `onDeleted` is how the body closes the dialog it sits in.
    (props) => createElement(DialogLoadFailed, { open: true, onClose: () => props.onDeleted?.() })
);
