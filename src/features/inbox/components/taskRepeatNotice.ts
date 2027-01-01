import { fmt } from "../../../i18n";
import type { InboxMessages } from "../../../i18n/sections/inbox";
import type { InboxItemProps } from "../../../types/common";
import { TASK_REPEAT_KIND } from "./inboxItemConfig";

const line = (text: string, bold = false) => ({
    type: "paragraph",
    props: { textColor: "default", textAlignment: "left", backgroundColor: "default" },
    content: [{ type: "text", text, styles: bold ? { bold: true } : {} }],
    children: [],
});

type Item = Pick<InboxItemProps, "itemType" | "itemOptionals">;

const isRepeatNotice = (item: Item): boolean =>
    item.itemType === 0 && item.itemOptionals?.kind === TASK_REPEAT_KIND;

/**
 * The notice about a repeating task (MIP-4106), in the reader's language: the server stores it in
 * English or Japanese, with the facts in `item_optionals`. Null for any other card, and for a
 * reason this app does not know: those show the stored text.
 */
export const taskRepeatNoticeBody = (item: Item, t: InboxMessages) => {
    if (!isRepeatNotice(item)) return null;
    const s = t.inbox.taskRepeat;
    const words = {
        too_many_open: s.tooManyOpen,
        no_tasks: s.noTasks,
        plan: s.plan,
        no_assignee: s.noAssignee,
    }[String(item.itemOptionals?.reason)];
    const title = item.itemOptionals?.task_title;
    if (!words || typeof title !== "string" || title === "") return null;
    const heading =
        item.itemOptionals?.reason === "no_assignee" ? s.noAssigneeTitle : s.pausedTitle;
    return [line(heading, true), line(fmt(words, { title }))];
};

/** The page of the task the notice is about, or null when it names none. */
export const taskRepeatNoticeHref = (item: Item): string | null => {
    if (!isRepeatNotice(item)) return null;
    // Its tasks are gone.
    if (item.itemOptionals?.reason === "no_tasks") return null;
    const project = Number(item.itemOptionals?.project_id);
    const task = Number(item.itemOptionals?.task_id);
    return project > 0 && task > 0 ? `/workspace/tasks/project/${project}/task/${task}` : null;
};
