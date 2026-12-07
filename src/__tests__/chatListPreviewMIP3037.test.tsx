/**
 * MIP-3037: the chat list showed one flattened line of the latest message. It now shows up to two
 * lines of the body, with links, mentions and `#` references looking as they do in the message.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { NavItem } from "../components/ui/nav/NavItem";
import { channelToLegacyChat } from "../features/chat/adapters/v3ToLegacy";
import { sameChatRender } from "../features/chat/components/sidebar/chatListItemEquality";
import { ChatListItemMessage } from "../features/chat/components/sidebar/ChatListItemMessage";
import { messagePreview } from "../features/chat/utils/messagePreview";
import { Channel, ChannelKind, Message } from "../types/channel";
import { AllChatProps } from "../types/chat";

const text = (value: string) => ({ type: "text", text: value, styles: {} });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content, children: [] });
const mention = (userId: string, userName: string) => ({
    type: "mention",
    props: { userId, userName },
});
const link = (href: string, label: string) => ({ type: "link", href, content: [text(label)] });
const taskRef = {
    type: "hashTask",
    props: { taskId: "42", projectId: "1", displayId: "PRJ-42", title: "Ship it", labelMode: "" },
};
const image = { type: "image", props: { url: "https://x.test/cat.png", name: "cat.png" } };

const plain = (content: unknown) =>
    messagePreview(content).lines.map((line) =>
        line
            .map((part) =>
                part.kind === "text" || part.kind === "link"
                    ? part.text
                    : part.kind === "mention"
                      ? `@${part.userName}`
                      : part.kind === "ref"
                        ? `#${part.label}`
                        : part.kind
            )
            .join("")
    );

describe("the lines a preview is read from", () => {
    it("takes the first two lines that have something on them", () => {
        const body = [
            paragraph(text("first")),
            paragraph(),
            paragraph(text("   ")),
            paragraph(text("second")),
            paragraph(text("third")),
        ];
        expect(plain(body)).toEqual(["first", "second"]);
    });

    it("breaks a line where the text itself breaks (Shift+Enter)", () => {
        expect(plain([paragraph(text("one\ntwo\nthree"))])).toEqual(["one", "two"]);
    });

    it("keeps mentions, links and references as what they are", () => {
        const [line] = messagePreview([
            paragraph(
                mention("u2", "Aiko"),
                text(" see "),
                link("https://example.com/a", "the doc"),
                text(" and "),
                taskRef
            ),
        ]).lines;
        expect(line.map((part) => part.kind)).toEqual(["mention", "text", "link", "text", "ref"]);
        expect(line.at(-1)).toMatchObject({ entity: "task", label: "PRJ-42 · Ship it" });
    });

    it("reads nested list items after their parent", () => {
        const body = [
            {
                type: "bulletListItem",
                content: [text("parent")],
                children: [paragraph(text("child"))],
            },
        ];
        expect(plain(body)).toEqual(["parent", "child"]);
    });

    it("says when a message opens with a picture, and takes the words under it", () => {
        const preview = messagePreview([paragraph(), image, paragraph(text("the caption"))]);
        expect(preview.media).toBe(image);
        expect(preview.lines).toHaveLength(1);
        expect(messagePreview([paragraph(text("words first")), image]).media).toBeUndefined();
    });

    it("keeps an untitled reference and inline math, as the message does", () => {
        const body = [
            paragraph({ type: "hashNote", props: { noteId: "3", title: "" } }, text(" area is "), {
                type: "math",
                content: "x^2",
            }),
        ];
        expect(plain(body)).toEqual(["#note area is x^2"]);
    });

    it("has nothing to say about a body it cannot read", () => {
        for (const body of [undefined, null, "text", [null], [{ type: "paragraph" }]]) {
            expect(messagePreview(body).lines).toEqual([]);
        }
    });
});

const chatWith = (latest: Record<string, unknown>, latestMessageText = ""): AllChatProps =>
    ({
        chatId: "c1",
        chatType: 2,
        chatName: "Design",
        lastReadMessageId: "5",
        latestMessageText,
        latestMessage: { messageId: 5, content: [], ...latest },
    }) as unknown as AllChatProps;

const show = (chat: AllChatProps) =>
    render(
        <CssVarsProvider>
            <ChatListItemMessage chat={chat} myUserId="me" />
        </CssVarsProvider>
    ).container;

describe("the row's preview", () => {
    it("shows two lines, with the link and the reference marked and nothing to click", () => {
        const row = show(
            chatWith(
                {
                    content: [
                        paragraph(mention("u2", "Aiko"), text(" please check")),
                        paragraph(link("https://example.com/a", "https://example.com/a"), taskRef),
                    ],
                },
                "@Aiko please check"
            )
        );

        expect(row.querySelectorAll("br")).toHaveLength(1);
        expect(row.textContent).toBe("@Aiko please checkhttps://example.com/a#PRJ-42 · Ship it");
        expect(row.querySelector('[data-preview="link"]')?.textContent).toBe(
            "https://example.com/a"
        );
        expect(row.querySelector('[data-preview="task"]')?.textContent).toBe("#PRJ-42 · Ship it");
        // The row is one button: a link or a button inside it would be a second target.
        expect(row.querySelector("a, button, [role='button'], [tabindex]")).toBeNull();
    });

    it("shows a reference the stored preview text leaves out", () => {
        const row = show(chatWith({ content: [paragraph(taskRef)] }, ""));
        expect(row.textContent).toBe("#PRJ-42 · Ship it");
    });

    it.each([
        ["a task card", { storedPreviewOnly: true }],
        ["a message of a task thread", { taskId: 42 }],
    ])("keeps the stored text for %s", (_name, extra) => {
        const row = show(
            chatWith(
                {
                    content: [paragraph(text("🧾 Ship it")), paragraph(text("Status Open"))],
                    ...extra,
                },
                "Ship it"
            )
        );
        expect(row.textContent).toBe("Ship it");
        expect(row.querySelector("br")).toBeNull();
    });

    it("keeps a picture's label as the first line and puts the words under it", () => {
        const row = show(
            chatWith({ content: [image, paragraph(text("look at this"))] }, "Image: cat.png")
        );
        expect(row.textContent).toBe("Image: cat.pnglook at this");
        expect(row.querySelectorAll("br")).toHaveLength(1);
    });

    it("does not show a caption twice when the stored text is the caption itself", () => {
        const row = show(
            chatWith({ content: [image, paragraph(text("look at this"))] }, "look at this")
        );
        expect(row.textContent).toBe("Imagelook at this");
        expect(row.querySelectorAll("br")).toHaveLength(1);
    });

    it("shows both lines under an opening block that has no label (a diagram)", () => {
        const row = show(
            chatWith({
                content: [
                    { type: "diagram", props: {} },
                    paragraph(text("how it flows")),
                    paragraph(text("and why")),
                ],
            })
        );
        expect(row.textContent).toBe("how it flowsand why");
    });

    it("falls back to the stored text when there is no body", () => {
        expect(show(chatWith({ content: [] }, "sent earlier")).textContent).toBe("sent earlier");
    });
});

const message = (over: Partial<Message>): Message =>
    ({
        id: "m1",
        channelId: "c1",
        channelKind: ChannelKind.GM,
        sender: { userId: "u2", userName: "Aiko" },
        seq: 1,
        body: [paragraph(text("hello"))],
        bodyText: "hello",
        metadata: {},
        taskId: null,
        tsSent: "2026-12-08T00:00:00Z",
        tsUpdated: "2026-12-08T00:00:00Z",
        replyCount: 0,
        ...over,
    }) as Message;

const listed = (latestMessage: Message) =>
    channelToLegacyChat({
        channel: {
            id: "c1",
            kind: ChannelKind.GM,
            title: "Design",
            unreadCount: 0,
            latestMessage,
        } as unknown as Channel,
        isPinned: false,
        currentUserId: "me",
    });

describe("the two-line cut", () => {
    // jsdom lays nothing out: what is pinned is the style that makes a real browser cut each
    // line at the end of its own language (English in an Arabic UI lost its first letters).
    it("is set per language on the row", () => {
        const { container } = render(
            <CssVarsProvider>
                <NavItem lines={2} secondary="a preview" secondaryLines={2} />
            </CssVarsProvider>
        );
        const style = getComputedStyle(container.querySelector(".NavItem-secondary")!);
        expect(style.getPropertyValue("-webkit-line-clamp")).toBe("2");
        expect(style.getPropertyValue("unicode-bidi")).toBe("plaintext");
    });
});

describe("what the chat list is given", () => {
    it.each([
        ["a task card (its task)", { taskId: 7 }],
        ["a card the app posted (the task in its metadata)", { metadata: { taskId: 7 } }],
        ["a system line", { metadata: { systemNotice: "task_closed" } }],
    ])("marks %s as stored text only", (_name, over) => {
        expect(listed(message(over)).latestMessage?.storedPreviewOnly).toBe(true);
    });

    it("does not mark a person's own message", () => {
        expect(listed(message({})).latestMessage?.storedPreviewOnly).toBeUndefined();
    });

    it("does not mark a reply in a task thread that was also sent to the chat", () => {
        const reply = message({ taskId: 7, isThreadReply: true });
        expect(listed(reply).latestMessage?.storedPreviewOnly).toBeUndefined();
    });

    it("redraws a row whose latest message was edited below its first line", () => {
        const before = listed(message({}));
        const after = listed(
            message({
                body: [paragraph(text("hello")), paragraph(text("now with a second line"))],
                tsUpdated: "2026-12-08T00:01:00Z",
            })
        );
        expect(sameChatRender(before, before)).toBe(true);
        expect(after.latestMessageText).toBe(before.latestMessageText);
        expect(sameChatRender(before, after)).toBe(false);
    });
});
