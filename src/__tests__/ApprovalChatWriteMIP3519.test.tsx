/**
 * The approval cards of the assistant's three chat writes (MIP-3519): send, edit, delete.
 *
 *   - `chat` in the card's data draws them: who receives it, who is notified, the words as
 *     they will be stored (never the model's markdown), "cannot be undone" before a delete.
 *   - Without `chat` a card is what it was before.
 *   - `out_of_date` says so and takes the approve button away. The reason is written in the
 *     person's language from `out_of_date_code`; the server's sentence shows only for a code
 *     this client has no words for (MIP-3566).
 *   - Every key but `action` can be missing.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { readChatCard } from "../features/agentQA/approval/chatCardFacts";
import { ApprovalCard } from "../features/agentQA/ApprovalCard";
import { getToolLabel } from "../features/agentQA/toolLabels";
import { fmt } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { askAgentStream, type PendingApprovalPayload } from "../services/agentApi";

const paragraph = (...content: unknown[]) => ({ id: "b", type: "paragraph", content });
const text = (t: string) => ({ type: "text", text: t, styles: {} });
const link = (label: string, href: string) => ({ type: "link", href, content: [text(label)] });
const mention = (userName: string) => ({ type: "mention", props: { userId: "u", userName } });

const SEND = {
    action: "send",
    chat_id: "c1",
    chat_type: "gm",
    chat_name: "design",
    chat_url: "https://genosai.dev/workspace/chat/gm/c1",
    people_count: 6,
    thread: null,
    message: null,
    blocks: [paragraph(text("Review moved to "), text("Thursday."))],
    notifies: { count: 5, names: ["ana", "ben", "cat"] },
    mentioned_not_in_chat: [],
    out_of_date: null,
};

const OLD = {
    message_id: "m1",
    text: "Review is Tuesday",
    blocks: [paragraph(text("Review is Tuesday"))],
    files: 0,
    reply_count: 0,
    sent_at: "2026-12-23T05:05:00+00:00",
};

const EDIT = {
    ...SEND,
    action: "edit",
    message: OLD,
    blocks: [paragraph(text("Review is Thursday"))],
    notifies: { count: 0, names: [] },
};

const DELETE = {
    ...SEND,
    action: "delete",
    chat_type: "pm",
    chat_name: "Website",
    people_count: 4,
    message: { ...OLD, text: "Draft numbers", blocks: [paragraph(text("Draft numbers"))] },
    blocks: null,
    notifies: { count: 0, names: [] },
};

const TOOL = {
    send: "send_chat_message",
    edit: "edit_chat_message",
    delete: "delete_chat_message",
} as const;

const pendingOf = (
    chat: unknown,
    over: Partial<PendingApprovalPayload> = {}
): PendingApprovalPayload => {
    const action = (chat as { action?: keyof typeof TOOL } | undefined)?.action ?? "send";
    return {
        step: 1,
        tool_name: TOOL[action] ?? "send_chat_message",
        arguments:
            action === "delete"
                ? { message_id: "m1" }
                : { chat_id: "c1", body_text: "Review moved to **Thursday**." },
        editable: action === "delete" ? [] : ["body_text"],
        undoable: false,
        undo_reason: action === "delete" ? "irreversible_delete" : "notified_people",
        approval_token: "tok",
        run_id: "run",
        ...(chat === undefined ? {} : { chat }),
        ...over,
    };
};

const mount = (pending: PendingApprovalPayload, extra: Record<string, unknown> = {}) => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const view = render(
        <CssVarsProvider>
            <ApprovalCard
                approveLabel="Approve"
                pending={pending}
                rejectLabel="Reject"
                titleText="Approval required: Sending a message"
                onApprove={onApprove}
                onReject={onReject}
                {...extra}
            />
        </CssVarsProvider>
    );
    return { ...view, onApprove, onReject };
};

const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const card = () => screen.getByTestId("chat-write-card");
const says = (s: string) => expect(card().textContent).toContain(s);
const doesNotSay = (s: string) => expect(card().textContent).not.toContain(s);

afterEach(cleanup);

describe("send", () => {
    it("says who receives it, how many are notified and the words as they will be stored", () => {
        mount(pendingOf(SEND));
        expect(screen.getByText("Send a message as you?")).toBeTruthy();
        says("To: design · Group chat · 6 people");
        says("Notifies 5: ana, ben, cat +2");
        says("Review moved to Thursday.");
        // The model's markdown is only where the editor starts.
        doesNotSay("**Thursday**");
        doesNotSay("body_text");
        expect(screen.queryByText("Approval required: Sending a message")).toBeNull();
        expect(screen.queryByTestId("undo-chip")).toBeNull();
    });

    it("Send approves as proposed, Reject rejects", () => {
        const { onApprove, onReject } = mount(pendingOf(SEND));
        fireEvent.click(button("Send")!);
        expect(onApprove).toHaveBeenCalledWith();
        fireEvent.click(button("Reject")!);
        expect(onReject).toHaveBeenCalledWith();
    });

    it("counts nobody in words", () => {
        mount(pendingOf({ ...SEND, notifies: { count: 0, names: [] } }));
        says("Notifies nobody");
    });

    it("leaves the number of people off a direct message", () => {
        mount(
            pendingOf({
                ...SEND,
                chat_type: "dm",
                chat_name: "sam",
                people_count: 2,
                notifies: { count: 1, names: ["sam"] },
            })
        );
        says("To: sam · Direct message");
        doesNotSay("people");
        says("Notifies 1: sam");
    });

    it("shows where a link goes, and mentions by name", () => {
        mount(
            pendingOf({
                ...SEND,
                blocks: [
                    paragraph(mention("ana"), text(" see "), link("the plan", "https://x.test/p")),
                ],
            })
        );
        says("@ana see the plan (https://x.test/p)");
    });

    it("names who was mentioned but is not in the chat", () => {
        mount(pendingOf({ ...SEND, mentioned_not_in_chat: ["zed"] }));
        says("Not in this chat, so not told: zed");
        doesNotSay("zed, …");
    });

    it("marks a list of names the server may have cut short", () => {
        mount(pendingOf({ ...SEND, mentioned_not_in_chat: ["a", "b", "c", "d", "e"] }));
        says("a, b, c, d, e, …");
    });

    it.each([
        [6, "a, b, c, d, e +1"],
        [12, "a, b, c, d, e +7"],
    ])("counts the %i not told beyond the names, as Notifies does", (total, shown) => {
        mount(
            pendingOf({
                ...SEND,
                mentioned_not_in_chat: ["a", "b", "c", "d", "e"],
                mentioned_not_in_chat_count: total,
            })
        );
        says(`Not in this chat, so not told: ${shown}`);
        doesNotSay("…");
        // Left to right in any language.
        expect(
            within(card())
                .getByText(`+${total - 5}`)
                .getAttribute("dir")
        ).toBe("ltr");
    });

    it("adds nothing when the names are all of them", () => {
        mount(
            pendingOf({
                ...SEND,
                mentioned_not_in_chat: ["a", "b", "c", "d", "e"],
                mentioned_not_in_chat_count: 5,
            })
        );
        says("Not in this chat, so not told: a, b, c, d, e");
        doesNotSay("…");
        doesNotSay("+0");
    });

    it("says which thread a reply goes into", () => {
        mount(
            pendingOf({
                ...SEND,
                thread: { thread_id: "t1", sender_name: "sam", text: "Launch checklist" },
                notifies: { count: 1, names: ["sam"] },
            })
        );
        expect(screen.getByText("Send a reply as you?")).toBeTruthy();
        says("In a thread");
        says("sam");
        says("Launch checklist");
    });

    it("explains the count in a tooltip a tap opens", async () => {
        mount(pendingOf(SEND));
        fireEvent.click(screen.getByRole("button", { name: "Notifies 5" }), { detail: 0 });
        expect(await screen.findByRole("tooltip")).toHaveProperty(
            "textContent",
            "Everyone else in this chat."
        );
    });
});

describe("edit before send", () => {
    it("edits the text and sends only the change", () => {
        const { onApprove } = mount(pendingOf(SEND));
        fireEvent.click(button("Edit")!);
        const box = screen.getByRole("textbox", { name: "Message" });
        expect((box as HTMLTextAreaElement).value).toBe("Review moved to **Thursday**.");
        // The box replaces the words; who gets them stays.
        doesNotSay("Review moved to Thursday.");
        says("To: design");
        expect(screen.queryByText(/then approve/)).toBeNull();
        fireEvent.change(box, { target: { value: "Review is Friday." } });
        fireEvent.click(button("Send")!);
        expect(onApprove).toHaveBeenCalledWith({ body_text: "Review is Friday." });
    });

    it("says that a name typed with @ is not a mention", () => {
        mount(pendingOf(SEND));
        doesNotSay("A name typed with @ is not a mention.");
        fireEvent.click(button("Edit")!);
        says("A name typed with @ is not a mention.");
    });

    it("keeps naming who the proposal mentions, whatever the link's label says", () => {
        mount(
            pendingOf({
                ...SEND,
                blocks: [
                    paragraph(mention("bob"), text(" hi "), {
                        type: "mentionGroup",
                        props: { groupId: "g", groupName: "design-team" },
                    }),
                    { ...paragraph(), children: [paragraph(mention("bob"), mention("cat"))] },
                ],
            })
        );
        doesNotSay("Proposed mentions");
        fireEvent.click(button("Edit")!);
        says("Proposed mentions: @bob, @design-team, @cat");
    });

    it("an emptied message cannot be sent", () => {
        mount(pendingOf(SEND));
        fireEvent.click(button("Edit")!);
        fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
            target: { value: "  " },
        });
        expect((button("Send") as HTMLButtonElement).disabled).toBe(true);
    });

    it("a refused edit reopens on what was typed, with the server's sentence", () => {
        mount(pendingOf(SEND), {
            fieldErrors: { body_text: "A chat message cannot hold a table." },
            restoredEdits: { body_text: "| a |" },
        });
        const box = screen.getByRole("textbox", { name: "Message" });
        expect((box as HTMLTextAreaElement).value).toBe("| a |");
        expect(screen.getByText("A chat message cannot hold a table.")).toBeTruthy();
    });
});

describe("edit", () => {
    it("shows the old text struck through, the new one, and that the old is not kept", () => {
        mount(pendingOf(EDIT));
        expect(screen.getByText("Change your message?")).toBeTruthy();
        says("design · Group chat · 6 people");
        doesNotSay("To:");
        doesNotSay("Notifies");
        expect(card().querySelector("del")!.textContent).toContain("Review is Tuesday");
        expect(card().querySelector("ins")!.textContent).toContain("Review is Thursday");
        says("The old text is not kept.");
        expect(button("Save change")).toBeTruthy();
        expect(button("Reject")).toBeTruthy();
        expect(button("Edit")).toBeTruthy();
    });

    it("keeps the old text in sight while the new one is edited", () => {
        mount(pendingOf(EDIT));
        fireEvent.click(button("Edit")!);
        expect(card().querySelector("del")).toBeTruthy();
        expect(card().querySelector("ins")).toBeNull();
    });
});

describe("delete", () => {
    it("shows the message and says it cannot be undone, before Delete", () => {
        const { onApprove, onReject } = mount(pendingOf(DELETE));
        expect(screen.getByText("Delete your message?")).toBeTruthy();
        says("Website · Project chat · 4 people");
        says("Draft numbers");
        says("This cannot be undone.");
        // Said once.
        expect(screen.queryByTestId("undo-chip")).toBeNull();
        doesNotSay("thread");
        expect(button("Edit")).toBeNull();
        expect(button("Reject")).toBeNull();
        fireEvent.click(button("Keep")!);
        expect(onReject).toHaveBeenCalledWith();
        fireEvent.click(button("Delete")!);
        expect(onApprove).toHaveBeenCalledWith();
    });

    it("says that the message starts a thread", () => {
        mount(pendingOf({ ...DELETE, message: { ...DELETE.message, reply_count: 3 } }));
        says("Starts a thread with 3 replies.");
    });

    it("counts files without printing where they are kept", () => {
        mount(
            pendingOf({
                ...DELETE,
                message: {
                    ...DELETE.message,
                    files: 1,
                    blocks: [
                        paragraph(text("Draft numbers")),
                        { type: "file", props: { url: "private/abc.pdf" } },
                    ],
                },
            })
        );
        says("1 file attached");
        doesNotSay("private/abc.pdf");
    });

    it("keeps a GIF in sight beside an attached file", () => {
        mount(
            pendingOf({
                ...DELETE,
                message: {
                    ...DELETE.message,
                    files: 1,
                    blocks: [
                        { type: "file", props: { url: "private/abc.pdf" } },
                        { type: "image", props: { url: "https://media.example.com/a.gif?x=1" } },
                    ],
                },
            })
        );
        says("GIF");
        doesNotSay("abc.pdf");
    });

    it("keeps a formula in the words that would be lost", () => {
        mount(
            pendingOf({
                ...EDIT,
                message: {
                    ...OLD,
                    blocks: [paragraph(text("Energy: "), { type: "math", content: "E=mc^2" })],
                },
            })
        );
        says("Energy: E=mc^2");
    });
});

describe("out of date", () => {
    it.each([
        ["send", SEND, "Send", "Nothing will be sent."],
        ["edit", EDIT, "Save change", "Nothing will be changed."],
        ["delete", DELETE, "Delete", "Nothing will be deleted."],
    ])("%s says so and offers no approve", (_name, chat, approve, nothing) => {
        const { onReject } = mount(
            pendingOf({ ...chat, out_of_date: "Somebody joined the chat." })
        );
        says(nothing);
        says("Somebody joined the chat.");
        expect(button(approve)).toBeNull();
        expect(button("Edit")).toBeNull();
        fireEvent.click(button("Reject")!);
        expect(onReject).toHaveBeenCalledWith();
    });

    it.each(Object.entries(en.agentApproval.chatWrite.outOfDateReasons))(
        "writes `%s` in the app's words, not the server's",
        (code, words) => {
            mount(
                pendingOf({
                    action: "send",
                    out_of_date: "The server's own sentence.",
                    out_of_date_code: code,
                })
            );
            says(words);
            doesNotSay("The server's own sentence.");
            expect(button("Send")).toBeNull();
        }
    );

    it.each(["a_code_from_later", "toString", "__proto__"])(
        "shows the server's sentence, marked as English, for the unknown code %s",
        (code) => {
            mount(
                pendingOf({
                    ...SEND,
                    out_of_date: "The server's own sentence.",
                    out_of_date_code: code,
                })
            );
            const sentence = screen.getByText("The server's own sentence.");
            expect(sentence.getAttribute("lang")).toBe("en");
            expect(sentence.getAttribute("dir")).toBe("ltr");
        }
    );

    it("has words for every code the server sends, in every language", () => {
        // genos-api `agent/chat_write.py::_REASON_CODES`.
        const codes = [
            "cannot_check",
            "chat_changed",
            "thread_changed",
            "thread_start_changed",
            "message_changed",
            "somebody_joined",
            "more_people_told",
            "text_changed",
            "chat_unavailable",
            "outside_team",
            "chat_archived",
            "thread_gone",
            "message_unavailable",
            "not_your_message",
            "message_deleted",
            "task_message",
            "not_only_text",
            "mention_gone",
            "not_possible",
        ].sort();
        const english = en.agentApproval.chatWrite.outOfDateReasons as Record<string, string>;
        for (const [name, locale] of Object.entries({ en, ja, zh, es, fr, hi, ar })) {
            // The other six are typed as partial, so a gap would pass `tsc` and show English.
            const reasons = (locale.agentApproval?.chatWrite?.outOfDateReasons ?? {}) as Record<
                string,
                string
            >;
            expect(Object.keys(reasons).sort(), name).toEqual(codes);
            for (const [code, words] of Object.entries(reasons)) {
                expect(words.trim(), `${name}.${code}`).not.toBe("");
                if (name !== "en") expect(words, `${name}.${code}`).not.toBe(english[code]);
            }
        }
    });

    it("draws with nothing but the action and the sentence", () => {
        mount(pendingOf({ action: "delete", out_of_date: "That message is already deleted." }));
        expect(screen.getByText("Delete your message?")).toBeTruthy();
        says("That message is already deleted.");
        expect(button("Delete")).toBeNull();
        expect(button("Reject")).toBeTruthy();
        doesNotSay("people");
    });
});

describe("missing keys", () => {
    it.each(["send", "edit", "delete"])("%s draws with the action alone", (action) => {
        mount(pendingOf({ action }));
        expect(card()).toBeTruthy();
        doesNotSay("undefined");
        doesNotSay("NaN");
        doesNotSay("To:");
    });

    it("shows the proposed words when there are no blocks, never a blank approval", () => {
        mount(pendingOf({ action: "send" }));
        says("Review moved to **Thursday**.");
    });

    it("draws the old text from `text` when there are no blocks", () => {
        mount(pendingOf({ action: "delete", message: { text: "Only the text" } }));
        says("Only the text");
    });

    it("ignores values of the wrong kind", () => {
        expect(
            readChatCard({
                action: "send",
                chat_name: 5,
                people_count: "6",
                notifies: "all",
                thread: "x",
                message: [],
                blocks: "no",
                mentioned_not_in_chat: [1, "a"],
                mentioned_not_in_chat_count: "7",
                out_of_date: 3,
                out_of_date_code: 4,
            })
        ).toEqual({ action: "send", mentionedNotInChat: ["a"] });
    });

    it.each([undefined, null, "send", [], {}, { action: "forward" }])(
        "%s is no chat card",
        (value) => {
            expect(readChatCard(value)).toBeNull();
        }
    );
});

describe("without `chat` the card is the old one", () => {
    it("keeps the title, the key: value rows, Approve and the undo chip", () => {
        const { container } = mount(pendingOf(undefined));
        expect(screen.getByText("Approval required: Sending a message")).toBeTruthy();
        expect(screen.queryByTestId("chat-write-card")).toBeNull();
        expect(within(container).getByText("body_text:")).toBeTruthy();
        expect(screen.getByTestId("undo-chip")).toBeTruthy();
        expect(button("Approve")).toBeTruthy();
        expect(button("Reject")).toBeTruthy();
    });

    it("so does a `chat` this client cannot read", () => {
        mount(pendingOf({ action: "forward" }));
        expect(screen.getByText("Approval required: Sending a message")).toBeTruthy();
        expect(button("Approve")).toBeTruthy();
    });
});

describe("the stream", () => {
    const run = async (extra: Record<string, unknown>) => {
        const line = JSON.stringify({
            type: "tool_call_pending_approval",
            step: 1,
            tool_name: "send_chat_message",
            arguments: {},
            approval_token: "AT",
            run_id: "RID",
            ...extra,
        });
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(new Response(`${line}\n`, { status: 200 }))
        );
        const onPendingApproval = vi.fn();
        await askAgentStream({
            query: "q",
            teamId: "t",
            accessToken: "tok",
            onSources: vi.fn(),
            onDelta: vi.fn(),
            onDone: vi.fn(),
            onError: vi.fn(),
            onPendingApproval,
        });
        vi.unstubAllGlobals();
        return onPendingApproval.mock.calls[0][0] as PendingApprovalPayload;
    };

    it("keeps `chat` on the card", async () => {
        expect((await run({ chat: SEND })).chat).toEqual(SEND);
    });

    it("adds no key to a card that had none", async () => {
        expect("chat" in (await run({}))).toBe(false);
    });
});

describe("every language", () => {
    const OTHERS = { ja, es, fr, zh, ar, hi };
    const names = Object.keys(OTHERS) as Array<keyof typeof OTHERS>;
    const leaves = (node: unknown, trail = ""): Array<[string, string]> =>
        typeof node === "string"
            ? [[trail, node]]
            : Object.entries((node ?? {}) as Record<string, unknown>).flatMap(([k, v]) =>
                  leaves(v, trail ? `${trail}.${k}` : k)
              );
    const english = leaves(en.agentApproval.chatWrite);
    const TOOLS = ["send_chat_message", "edit_chat_message", "delete_chat_message"];

    // Read from each language's own catalog: the loader would fill a gap with English.
    it.each(names)("%s has its own words for every chat string", (name) => {
        const own = new Map(leaves(OTHERS[name].agentApproval?.chatWrite));
        expect(english.filter(([path]) => !own.has(path)).map(([path]) => path)).toEqual([]);
        expect(english.filter(([path, words]) => own.get(path) === words)).toEqual([]);
        const toolNames = OTHERS[name].agentApproval?.toolNames as Record<string, string>;
        for (const tool of TOOLS) expect(toolNames[tool]).toBeTruthy();
    });

    it.each(names)("%s fills every placeholder", (name) => {
        const own = OTHERS[name].agentApproval!.chatWrite!;
        for (const [path, words] of leaves(own)) {
            const said = fmt(words, { count: 3, names: "a", time: "t" });
            expect({ path, said }).toEqual({
                path,
                said: expect.not.stringMatching(/[{}#]/),
            });
        }
        expect(fmt(own.notInChat!, { names: "zed" })).toContain("zed");
        expect(fmt(own.sentAt!, { time: "12:00" })).toContain("12:00");
        expect(fmt(own.notifies!, { count: 7 })).toContain("7");
    });

    it("names the three tools in English", () => {
        expect(TOOLS.map((tool) => getToolLabel(tool, en))).toEqual([
            "Sending a message",
            "Editing a message",
            "Deleting a message",
        ]);
    });
});
