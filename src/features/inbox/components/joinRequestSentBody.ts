import type { TasksMessages } from "../../../i18n/sections/tasks";
import type { InboxItemProps } from "../../../types/common";

const paragraph = (content: unknown[]) => ({
    type: "paragraph",
    props: { textColor: "default", textAlignment: "left", backgroundColor: "default" },
    content,
    children: [],
});

const run = (text: string, styles: Record<string, unknown> = {}) => ({
    text,
    type: "text",
    styles,
});

/**
 * The body of the "you sent a join request" notice, in the reader's language (MIP-3480).
 *
 * genos-sockets files the notice with an English body and
 * `item_optionals.join_request_sent = {kind: "gm" | "project", name}`. Null for any other card,
 * which shows its stored body. `item_optionals` is free-form, so the shape is checked here.
 */
export const joinRequestSentBody = (
    item: Pick<InboxItemProps, "itemType" | "itemOptionals">,
    t: TasksMessages
) => {
    if (item.itemType !== 0) return null;
    const marker = item.itemOptionals?.join_request_sent as
        | { kind?: unknown; name?: unknown }
        | undefined;
    const name = marker?.name;
    if (typeof name !== "string" || name === "") return null;

    let prefix: string;
    let suffix: string;
    if (marker?.kind === "gm") {
        const { joinRequestPrefix, joinRequestSuffix } = t.chat.modals.joinGM;
        [prefix, suffix] = [joinRequestPrefix, joinRequestSuffix];
    } else if (marker?.kind === "project") {
        const { requestMessagePrefix, requestMessageSuffix } = t.tasks.modals.joinProject;
        [prefix, suffix] = [requestMessagePrefix, requestMessageSuffix];
    } else {
        return null;
    }

    return [
        paragraph([run(prefix), run(name, { bold: true, textColor: "pink" }), run(suffix)]),
        paragraph([]),
    ];
};
