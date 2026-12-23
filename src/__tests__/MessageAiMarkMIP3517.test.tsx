/**
 * MIP-3517: every chat message AI wrote is marked. Claude and ChatGPT keep their icons
 * (MIP-1570); anything else AI wrote (`metadata.via` of another connected app, an API key,
 * or Genos's assistant) shows a plain "AI" in the message header and the chat-list row.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    channelToLegacyChat,
    v3MessageToLegacy,
    v3ThreadMessageToLegacy,
} from "../features/chat/adapters/v3ToLegacy";
import { BubbleUserName } from "../features/chat/components/bubbles/BubbleUserName";
import { sameChatRender } from "../features/chat/components/sidebar/chatListItemEquality";
import { ChatListItemMessage } from "../features/chat/components/sidebar/ChatListItemMessage";
import { computeMessageItemMetas } from "../features/chat/utils/messageItemMetas";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { UserProps } from "../types/admin";
import { ChannelKind, type Channel, type Message } from "../types/channel";
import type { AllChatProps } from "../types/chat";

afterEach(cleanup);

const AI_WRITERS = [{ kind: "agent" }, { kind: "api_key" }, { kind: "oauth" }];
const NOT_AI = [{ kind: "app" }, { kind: "rule" }, { app: "claude" }, "agent", null];

const message = (metadata: Record<string, unknown>, over: Partial<Message> = {}): Message =>
    ({
        id: "m-1",
        channelId: "c-1",
        channelKind: ChannelKind.DM,
        sender: {
            userId: "u2",
            userName: "Ann",
            userEmail: "",
            avatarImgPath: "",
            isSystemUser: false,
        },
        seq: 7,
        body: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }],
        bodyText: "hi",
        parentId: null,
        threadRootId: null,
        isThreadReply: false,
        replyCount: 0,
        reactions: [],
        mentions: [],
        attachments: [],
        metadata,
        taskId: null,
        displayId: null,
        taskStatus: null,
        editedAt: null,
        deletedAt: null,
        tsSent: "2026-11-15T09:12:00Z",
        tsUpdated: "2026-11-15T09:12:00Z",
        ...over,
    }) as Message;

const chatOf = (m: Message) =>
    channelToLegacyChat({
        channel: {
            id: "c-1",
            kind: ChannelKind.DM,
            title: "Ann",
            profileImageUrl: "",
            projectId: null,
            ownerId: null,
            isPrivate: false,
            legacyChatId: null,
            latestMessage: m,
            unreadCount: 0,
            tsCreated: "2026-11-15T09:00:00Z",
            tsUpdated: "2026-11-15T09:12:00Z",
        } as unknown as Channel,
        isPinned: false,
        currentUserId: "u1",
    });

describe("adapters: metadata.via -> viaAi", () => {
    const all = (m: Message) => [
        v3MessageToLegacy({ message: m, channelId: "c-1", chatType: 1 }),
        v3ThreadMessageToLegacy({
            message: m,
            channelId: "c-1",
            threadRootUuid: "root",
            chatType: 1,
        }),
        chatOf(m).latestMessage,
    ];

    it.each(AI_WRITERS)("marks what %o wrote", (via) => {
        for (const row of all(message({ via }))) {
            expect(row.viaAi).toBe(true);
            expect(row.viaApp).toBeUndefined();
        }
    });

    it("gives Claude and ChatGPT their icon and not the plain mark", () => {
        for (const app of ["claude", "chatgpt"]) {
            for (const row of all(message({ via: { kind: "oauth", app } }))) {
                expect(row.viaApp).toBe(app);
                expect("viaAi" in row).toBe(false);
            }
        }
    });

    it.each(NOT_AI)("marks nothing for %o", (via) => {
        for (const row of all(message({ via }))) expect("viaAi" in row).toBe(false);
    });
});

const sender = { userId: "u2", userName: "Ann" } as unknown as UserProps;

const header = (props: { viaAi?: boolean; isSimpleBubble?: boolean; chatType?: number }) =>
    render(
        <CssVarsProvider>
            <BubbleUserName
                chatType={props.chatType ?? 1}
                dtSent="09:12"
                isSent={false}
                isSimpleBubble={props.isSimpleBubble ?? false}
                isThread={false}
                sender={sender}
                taskId={props.chatType === 3 ? 4 : null}
                taskStatus={null}
                tsSent="2026-11-15T09:12:00Z"
                tsUpdated="2026-11-15T09:12:00Z"
                viaAi={props.viaAi}
            />
        </CssVarsProvider>
    );

describe("the message header", () => {
    it.each([
        ["plain", {}],
        ["grouped", { isSimpleBubble: true }],
        ["task card", { chatType: 3 }],
    ])("shows the AI mark (%s)", (_label, props) => {
        header({ viaAi: true, ...props });
        expect(screen.getByRole("button", { name: en.chat.bubble.aiMarkHint })).toHaveTextContent(
            "AI"
        );
    });

    it("shows nothing for a person's message", () => {
        header({});
        expect(screen.queryByText("AI")).toBeNull();
    });

    it("opens and closes its words on a tap, without acting on the bubble", async () => {
        const onBubble = vi.fn();
        const onDoubleClick = vi.fn();
        render(
            <CssVarsProvider>
                <div onClick={onBubble} onDoubleClick={onDoubleClick}>
                    <BubbleUserName
                        chatType={1}
                        dtSent="09:12"
                        isSent={false}
                        isSimpleBubble={false}
                        isThread={false}
                        sender={sender}
                        taskId={null}
                        taskStatus={null}
                        tsSent="2026-11-15T09:12:00Z"
                        tsUpdated="2026-11-15T09:12:00Z"
                        viaAi
                    />
                </div>
            </CssVarsProvider>
        );
        const mark = screen.getByRole("button", { name: en.chat.bubble.aiMarkHint });
        const tap = () => {
            fireEvent.pointerDown(mark, { pointerType: "touch" });
            fireEvent.click(mark, { detail: 1 });
        };
        tap();
        expect(await screen.findByRole("tooltip")).toHaveTextContent(en.chat.bubble.aiMarkHint);
        expect(onBubble).not.toHaveBeenCalled();
        tap();
        await vi.waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
        fireEvent.doubleClick(mark);
        expect(onDoubleClick).not.toHaveBeenCalled();
    });
});

describe("the chat-list row", () => {
    const row = (m: Message) =>
        render(
            <CssVarsProvider>
                <ChatListItemMessage chat={chatOf(m) as unknown as AllChatProps} myUserId="u1" />
            </CssVarsProvider>
        );

    it("shows the AI mark before the preview", () => {
        row(message({ via: { kind: "agent" } }));
        expect(screen.getByRole("img", { name: en.chat.bubble.aiMarkHint })).toHaveTextContent(
            "AI"
        );
        // Purely visual: the row stays one tap target.
        expect(screen.queryByRole("button", { name: en.chat.bubble.aiMarkHint })).toBeNull();
    });

    it("shows nothing for a person's latest message", () => {
        row(message({}));
        expect(screen.queryByRole("img", { name: en.chat.bubble.aiMarkHint })).toBeNull();
    });

    it("repaints when only the mark changes (a hand edit removes it)", () => {
        const marked = chatOf(message({ via: { kind: "agent" } })) as unknown as AllChatProps;
        const plain = chatOf(message({})) as unknown as AllChatProps;
        expect(sameChatRender(marked, plain)).toBe(false);
    });
});

describe("grouping: a marked message always has its own header", () => {
    const row = (minute: number, mark: { viaAi?: boolean; viaApp?: string } = {}) => ({
        tsSent: `2026-11-15 09:0${minute}:00`,
        sender: { userId: "u2" },
        ...mark,
    });
    const grouped = (...rows: ReturnType<typeof row>[]) =>
        computeMessageItemMetas(rows, false, 1).map((m) => m.isSimpleBubble);

    it("never joins a marked message to a group, nor the next message to it", () => {
        expect(grouped(row(0), row(1, { viaAi: true }), row(2), row(3))).toEqual([
            false,
            false,
            false,
            true,
        ]);
        expect(grouped(row(0), row(1, { viaApp: "claude" }))).toEqual([false, false]);
        expect(grouped(row(0, { viaAi: true }), row(1, { viaAi: true }))).toEqual([false, false]);
    });

    it("groups a person's messages as before", () => {
        expect(grouped(row(0), row(1))).toEqual([false, true]);
    });
});

it("has the mark and its words in every language", () => {
    for (const locale of [en, ja, zh, es, fr, hi, ar]) {
        expect(locale.chat?.bubble?.aiMark).toBeTruthy();
        expect(locale.chat?.bubble?.aiMarkHint).toBeTruthy();
    }
});
