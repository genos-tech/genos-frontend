// MIP-3818: whatever an approval card stands for, the card says it. For every tool that writes and
// every field it takes, two different values must give two different cards.
//
// writeToolFields.json lists the tools and fields of genos-api (`requires_approval`, with the
// parameters that sit behind a switch). A field that is missing there is still shown on the card:
// `OtherFields` lists whatever a card does not know.
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ApprovalCard } from "../features/agentQA/ApprovalCard";
import { I18nProvider } from "../i18n/I18nProvider";
import tools from "./fixtures/writeToolFields.json";

type Field =
    | string
    | { enum: string[] }
    | { rows: Record<string, Field> }
    | { object: Record<string, Field> };
type Fields = Record<string, Field>;

const DATES = /_date$|^target_date$/;
const TIMES = /_iso$|^remind_at$/;

/** One of two different values for a field, as the event carries it (ids arrive as names). */
const valueOf = (name: string, field: Field, which: 0 | 1): unknown => {
    if (typeof field === "object") {
        if ("enum" in field) return field.enum[which % field.enum.length];
        if ("rows" in field) return [allOf(field.rows, which)];
        return allOf(field.object, which);
    }
    if (field === "boolean") return which === 1;
    if (DATES.test(name)) return `2027-03-0${which + 1}`;
    if (TIMES.test(name)) return `2027-03-0${which + 1}T09:00:00+09:00`;
    if (name === "url" || name === "pr_url") return `https://example.com/${name}-${which}`;
    if (name === "parent_index") return undefined;
    if (field === "array") return [`${name}-${which}`];
    if (name === "remind_in_minutes" || name === "occurrence") return which + 5;
    return `${name}-${which}`;
};
const allOf = (fields: Fields, which: 0 | 1): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(fields)
            .map(([k, f]) => [k, valueOf(k, f, which)] as const)
            .filter(([, v]) => v !== undefined)
    );

const cardText = (tool: string, args: Record<string, unknown>): string => {
    const { container, unmount } = render(
        <I18nProvider>
            <ApprovalCard
                approveLabel="Approve"
                rejectLabel="Reject"
                titleText="Approval"
                pending={
                    {
                        step: 1,
                        tool_name: tool,
                        arguments: args,
                        approval_token: "t",
                        run_id: "r",
                    } as never
                }
                onApprove={vi.fn()}
                onReject={vi.fn()}
            />
        </I18nProvider>
    );
    container
        .querySelectorAll<HTMLElement>('button[aria-label="Show details"]')
        .forEach((b) => fireEvent.click(b));
    const text = container.textContent ?? "";
    unmount();
    return text;
};

// Fields a call leaves without effect: the server ignores or refuses them there, or takes one of two.
const NO_EFFECT: Record<string, string> = {
    "create_note personal": "chat_id thread_id",
    "create_note team": "chat_id thread_id",
    "create_note task": "chat_id thread_id",
    // The card says "Thread"; its id would tell a person nothing.
    "create_note chat": "thread_id",
    // `values` (a tag field) goes before `value`.
    "create_task ": "custom_fields[].value",
    // A new milestone, or an existing one. Indexes are drawn as "blocked by <title>".
    "create_task_plan ": "existing_milestone_id tasks[].blocked_by_indexes",
    // A time, or a number of minutes.
    "create_todo_item ": "remind_in_minutes",
    "update_todo_item ": "remind_in_minutes",
    // A folder, or a note.
    "favorite_note personal": "note_id",
    "favorite_note team": "note_id",
    "favorite_note shared": "note_id",
    "favorite_note task": "note_id",
    "favorite_note chat": "note_id",
    "manage_milestone create": "folder_name milestone_id task_id",
    "manage_milestone update": "folder_name task_id",
    "manage_milestone create_folder":
        "assignee_ids due_date effort_level milestone_folder_id milestone_id priority sprint_id start_date status tags task_id",
    "manage_milestone rename_folder":
        "assignee_ids due_date effort_level milestone_folder_id milestone_id priority sprint_id start_date status tags task_id",
    "manage_milestone delete_folder":
        "assignee_ids due_date effort_level folder_name milestone_id priority sprint_id start_date status tags task_id",
    "manage_note_folder create": "folder_id",
    "manage_note_folder rename": "parent_folder_id space",
    "manage_note_folder move": "name space",
    // The note is named by its title.
    "manage_note_sharing share": "note_type",
    "manage_note_sharing unshare": "note_type role",
    "manage_project create": "code project_id",
    "manage_project update": "is_private member_ids",
    "manage_project_labels create": "label_ids project_id",
    "manage_project_labels assign": "color name",
    "manage_project_labels unassign": "color name",
    "manage_project_members add": "unassign_open_tasks",
    "manage_project_members set_role": "unassign_open_tasks",
    "manage_project_members remove": "role",
    "manage_sprint create": "sprint_id",
    "manage_sprint update": "project_id",
    // A reaction, a flag, or a new text.
    "update_comment ": "body_text flag",
    // They only stop an edit of a text that has changed.
    "update_task ": "base_body_hash custom_fields[].value",
    ...Object.fromEntries(
        ["personal", "team", "shared", "task", "chat"].map((k) => [
            `edit_note_block ${k}`,
            "base_block_hash block_id",
        ])
    ),
};

const hidden: string[] = [];
const walk = (
    tool: string,
    where: string,
    fields: Fields,
    put: (changed: Record<string, unknown>) => Record<string, unknown>,
    base: Record<string, unknown>
) => {
    const before = cardText(tool, put(base));
    for (const [name, field] of Object.entries(fields)) {
        if (typeof field === "object" && "rows" in field) {
            walk(
                tool,
                `${where}${name}[].`,
                field.rows,
                (r) => put({ ...base, [name]: [r] }),
                (base[name] as Record<string, unknown>[])[0]
            );
            continue;
        }
        if (typeof field === "object" && "object" in field) {
            walk(
                tool,
                `${where}${name}.`,
                field.object,
                (r) => put({ ...base, [name]: r }),
                base[name] as Record<string, unknown>
            );
            continue;
        }
        const other = valueOf(name, field, 1);
        if (other === undefined) continue;
        if (cardText(tool, put({ ...base, [name]: other })) === before)
            hidden.push(`${where}${name}`);
    }
};

describe("an approval card", () => {
    it.each(Object.entries(tools as Record<string, Fields>))("%s", (tool, fields) => {
        const branch = Object.keys(fields).find(
            (k) => ["action", "op", "note_type"].includes(k) && typeof fields[k] === "object"
        );
        const kinds = branch ? (fields[branch] as { enum: string[] }).enum : [""];
        for (const kind of kinds) {
            hidden.length = 0;
            const rest = Object.fromEntries(Object.entries(fields).filter(([k]) => k !== branch));
            const base = { ...allOf(rest, 0), ...(branch ? { [branch]: kind } : {}) };
            walk(tool, "", rest, (a) => a, base);
            const known = (NO_EFFECT[`${tool} ${kind}`] ?? "").split(" ").filter(Boolean);
            expect([...hidden].sort(), `${tool} ${kind}`).toEqual(known.sort());
        }
    });

    // What is done, not only what it is done with: two actions never share a card.
    it.each(
        Object.entries(tools as Record<string, Fields>).flatMap(([tool, fields]) =>
            ["action", "op"].flatMap((k) =>
                typeof fields[k] === "object" ? [[tool, k, fields] as const] : []
            )
        )
    )("tells the actions of %s apart", (tool, branch, fields) => {
        const kinds = [...(fields[branch] as { enum: string[] }).enum, "an_action_of_tomorrow"];
        const texts = kinds.map((kind) => cardText(tool, { ...allOf(fields, 0), [branch]: kind }));
        kinds.forEach((kind, i) => {
            const same = kinds.filter((_, j) => j !== i && texts[j] === texts[i]);
            expect(same, `${tool} ${kind}`).toEqual([]);
        });
    });

    // The server takes these from other apps; the assistant is not offered them.
    it.each([
        ["manage_project_members", { action: "add_group", group_id: "Everyone", project_id: "P" }],
        ["manage_note_sharing", { action: "share_group", group_id: "Everyone", note_id: 1 }],
    ])("lists what %s was asked when the card does not know the action", (tool, args) => {
        const text = cardText(tool, args);
        expect(text).toContain(args.action);
        expect(text).toContain("Everyone");
    });

    it("says that a folder is moved, and where to", () => {
        const args = { action: "move", folder_id: "Salaries", name: "Q1 ideas" };
        const inside = cardText("manage_note_folder", { ...args, parent_folder_id: "Team wiki" });
        expect(inside).toContain("Move folder Salaries into Team wiki");
        expect(inside).toContain("can change who can open the folder");
        expect(inside).not.toContain("Create folder");
        expect(cardText("manage_note_folder", { ...args, parent_folder_id: null })).toContain(
            "Move folder Salaries to the top level"
        );
    });

    it("lists a field the app does not know yet", () => {
        expect(cardText("create_task", { title: "A", visible_to: "everyone" })).toContain(
            "visible to: everyone"
        );
        expect(
            cardText("update_tasks_bulk", { updates: [{ task_id: 1, owner: "Sam" }] })
        ).toContain("owner: Sam");
    });

    it("says who gets a task when nothing else changes", () => {
        const text = cardText("update_tasks_bulk", {
            updates: [
                {
                    task_id: 1,
                    display_id: "WRD-1",
                    title: "Plan",
                    assignee_id: "sam",
                    current: { assignee_id: "ken" },
                },
            ],
        });
        expect(text).toContain("Assignee: ken → sam");
        expect(text).not.toContain("no field changes");
    });

    it("says that a person is removed from a project, not added", () => {
        const args = { action: "remove", user_id: "sam", project_id: "Site" };
        expect(cardText("manage_project_members", args)).toContain("Remove sam from Site");
        expect(
            cardText("manage_project_members", { ...args, unassign_open_tasks: true })
        ).toContain("Their open tasks there lose their assignee.");
    });

    it.each([
        [
            "plain text, emoji and Arabic",
            "Hi 👨‍👩‍👧 🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F} مرحبا\u200F!",
            false,
        ],
        ["a zero-width space", "Hi\u200Bthere", true],
        ["a direction override", "abc\u202Etxt.exe", true],
        ["tag letters", "Hi\u{E0041}\u{E0042}", true],
    ])("warns of characters nobody can see: %s", (_, body, warns) => {
        const text = cardText("add_comment", { task_id: "WRD-1", body_text: body });
        expect(text.includes("characters you can't see")).toBe(warns);
    });
});
