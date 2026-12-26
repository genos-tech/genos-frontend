/**
 * Message links in a project chat (MIP-3763). A copied link names the message by its id. A
 * number in the address is a task's number (a clicked card writes one) or, when no card has
 * it, the message's number in the chat.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { BubbleMoreMenu } from "../features/chat/components/bubbles/BubbleMoreMenu";
import { resolveV3MessageUuid } from "../features/chat/utils/channelIdResolvers";
import { focusUuidForMainChat } from "../features/chat/utils/messageFocusKey";
import { parseChatRoute } from "../features/chat/utils/parseChatRoute";
import { BubbleActionsPreferenceProvider } from "../hooks/common/useBubbleActionsPreference";
import { enFull as en } from "../i18n/locales/en/full";
import { channelService } from "../services/channel/channelService";
import { ChannelKind, type Message } from "../types/channel";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("../features/chat/components/modals/ModalDeleteMessage", () => ({
    ModalDeleteMessage: () => null,
}));
vi.spyOn(console, "warn").mockImplementation(() => {});

const CHANNEL = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

/** The chat's rows: (seq, task number). Seq 2 is the card of task 7; task 3 is seq 4's. */
const ROWS: [number, number | null][] = [
    [1, null],
    [2, 7],
    [3, null],
    [4, 3],
];

const row = (seq: number, taskId: number | null): Message => ({
    id: id(seq),
    channelId: CHANNEL,
    channelKind: ChannelKind.PM,
    sender: {
        userId: "user-a",
        userName: "Alice",
        userEmail: "a@x",
        avatarImgPath: null,
        isSystemUser: false,
    },
    seq,
    body: [],
    bodyText: `m${seq}`,
    parentId: null,
    threadRootId: null,
    isThreadReply: false,
    replyCount: 0,
    reactions: [],
    mentions: [],
    attachments: [],
    metadata: {},
    taskId,
    displayId: null,
    taskStatus: null,
    editedAt: null,
    deletedAt: null,
    tsSent: "2026-01-02T00:00:00Z",
    tsUpdated: "2026-01-02T00:00:00Z",
});

/** The same rows as the preview dialog holds them. */
const paneRows = ROWS.map(([seq, taskId]) => ({
    messageId: seq,
    messageIdWithChatId: id(seq),
    taskId,
})) as never;

/** What the address focuses: in the chat page, and in the preview dialog. */
const opened = (ref: number | string) => [
    resolveV3MessageUuid(CHANNEL, ref, true),
    focusUuidForMainChat(ref, 3, paneRows) ?? null,
];

const copyLink = async (chatType: number, seq: number, taskId: number | null) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(
        <CssVarsProvider>
            <BubbleActionsPreferenceProvider>
                <BubbleMoreMenu
                    accessToken="tok"
                    chat={{ chatId: CHANNEL, chatType } as never}
                    flaggedMessages={[]}
                    isSent={false}
                    myself={{ userId: "u-1", teamId: "t-1" } as never}
                    replyHandler={vi.fn()}
                    setCurrentChat={vi.fn()}
                    setEditTargetMessage={vi.fn()}
                    setFlaggedMessages={vi.fn()}
                    setIsInEdit={vi.fn()}
                    setUnwrapAll={vi.fn()}
                    setUnwrapCode={vi.fn()}
                    socket={null}
                    unwrapAll={false}
                    unwrapCode={false}
                    useCM={{ flaggedMessages: [] } as never}
                    usePM={{} as never}
                    useTM={{} as never}
                    message={
                        {
                            content: "hello",
                            isFlagged: false,
                            messageId: seq,
                            messageIdWithChatId: id(seq),
                            numReplies: 0,
                            sender: { userId: "u-2", userName: "Other", isSystemUser: false },
                            taskId,
                        } as never
                    }
                />
            </BubbleActionsPreferenceProvider>
        </CssVarsProvider>
    );
    fireEvent.click(screen.getAllByRole("button").at(-1) as HTMLElement);
    fireEvent.click(
        screen.getByRole("menuitem", { name: en.chat.messageActions.copyMessageLink })
    );
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    return new URL(writeText.mock.calls[0][0] as string).pathname;
};

beforeAll(() => {
    for (const [seq, taskId] of ROWS) channelService.handleMessageCreated(row(seq, taskId));
});
afterEach(cleanup);

describe("a link copied from a project chat", () => {
    it.each(ROWS)(
        "opens message %i (task %s), the one it was copied from",
        async (seq, taskId) => {
            const ref = parseChatRoute(await copyLink(3, seq, taskId)).messageId!;
            expect(opened(ref)).toEqual([id(seq), id(seq)]);
        }
    );

    it("names a group chat's message by its number", async () => {
        expect(await copyLink(2, 2, null)).toBe(`/workspace/chat/gm/${CHANNEL}/message/2`);
    });
});

describe("a number in a project chat's address", () => {
    it("opens the card of that task", () => {
        expect(opened(7)).toEqual([id(2), id(2)]);
        // Seq 3 is another message: the task's number comes first.
        expect(opened(3)).toEqual([id(4), id(4)]);
    });

    it("opens the message with that number when no card has it", () => {
        expect(opened(1)).toEqual([id(1), id(1)]);
    });

    it("opens nothing when neither has it", () => {
        expect(opened(99)).toEqual([null, null]);
    });
});
