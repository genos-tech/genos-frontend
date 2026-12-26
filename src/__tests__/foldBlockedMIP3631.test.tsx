/**
 * What a blocked person says in a shared place is one line until the reader opens it (MIP-3631).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import {
    act,
    cleanup,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ReactionTaskCommentEmojiDisplay } from "../components/ui/emoji/ReactionTaskCommentEmojiDisplay";
import { BubbleUnderBar } from "../features/chat/components/bubbles/BubbleUnderBar";
import { ChatListItemMessage } from "../features/chat/components/sidebar/ChatListItemMessage";
import {
    forgetBlock,
    loadBlocks,
    rememberBlock,
    resetBlocks,
    useBlocks,
} from "../features/safety/blockStore";
import { FoldedLine } from "../features/safety/fold/FoldedLine";
import { computeFolds } from "../features/safety/fold/folds";
import { useFoldedPeople, useOpenedFolds } from "../features/safety/fold/useFoldedPeople";
import { ReportHost } from "../features/safety/ReportHost";
import type { UserProps } from "../types/admin";
import type { AllChatProps, MessageProps } from "../types/chat";
import type { ReactionProps } from "../types/common";
import type { TaskCommentProps } from "../types/tasks";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "h.eyJ1c2VyX2lkIjoidS05In0.s" }),
}));

const viktor = { id: "u-2", name: "Viktor Hale", avatarImgPath: "", isDeleted: false };
const block = { person: viktor, blockedAt: "2026-12-24T01:00:00Z" };
let asked = 0;

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());
beforeEach(() => {
    asked = 0;
    resetBlocks();
    setSafetySwitch(true);
    server.use(
        http.get("*/api/v3/blocks/", () => {
            asked += 1;
            return HttpResponse.json({ blocks: [block] });
        })
    );
});
afterEach(() => {
    cleanup();
    server.resetHandlers();
});

const says = (key: string, userId: string) => ({ key, userId, userName: `name ${userId}` });
const folds = (rows: ReturnType<typeof says>[], opened: string[] = [], newDay: number[] = []) =>
    [
        ...computeFolds(
            rows,
            (row) => row,
            (id) => id === "bad" || id === "worse",
            new Set(opened),
            (index) => newDay.includes(index)
        ),
    ].map(([index, { first, run }]) => [index, first, run.keys.join(), run.open]);

describe("runs", () => {
    const rows = [says("a", "ok"), says("b", "bad"), says("c", "bad"), says("d", "worse")];
    it("groups what one person says in a row, and nobody else", () => {
        expect(folds(rows)).toEqual([
            [1, true, "b,c", false],
            [2, false, "b,c", false],
            [3, true, "d", false],
        ]);
        expect(folds([says("b", "bad"), says("a", "ok"), says("c", "bad")])).toHaveLength(2);
    });
    it("starts again on a new day", () => {
        expect(folds(rows, [], [2]).map((f) => f[2])).toEqual(["b", "c", "d"]);
    });
    it("a live message joins an open run as it is", () => {
        expect(folds([says("b", "bad"), says("c", "bad")], ["b"])).toEqual([
            [0, true, "b,c", true],
            [1, false, "b,c", true],
        ]);
    });
});

const Said = ({ userId, mark }: { userId: string; mark?: boolean }) => {
    const isFolded = useFoldedPeople();
    const { opened, toggle } = useOpenedFolds();
    const folded = isFolded(userId, mark);
    const open = !folded || opened.has("k");
    return (
        <>
            {folded && (
                <FoldedLine
                    messages={2}
                    name="Viktor Hale"
                    open={open}
                    onToggle={(next) => toggle(["k"], next)}
                />
            )}
            {open && <p>the words</p>}
        </>
    );
};
const show = (ui: React.ReactElement) =>
    render(
        <CssVarsProvider>
            <ReportHost />
            {ui}
        </CssVarsProvider>
    );

describe("the line", () => {
    it("takes the place of the words, and gives them back", async () => {
        show(<Said userId="u-2" />);
        const button = await screen.findByRole("button", {
            name: "Show: 2 messages from Viktor Hale",
        });
        expect(screen.queryByText("the words")).toBeNull();
        button.focus();
        fireEvent.click(button);
        expect(screen.getByText("the words")).toBeTruthy();
        // The same button, so the keyboard stays where it was.
        expect(document.activeElement).toBe(button);
        expect(button.getAttribute("aria-expanded")).toBe("true");
        fireEvent.click(button);
        expect(screen.queryByText("the words")).toBeNull();
    });

    it("comes and goes with a block, without reading anything again", async () => {
        server.use(http.get("*/api/v3/blocks/", () => HttpResponse.json({ blocks: [] })));
        const List = () => <p>{useBlocks().status}</p>;
        show(
            <>
                <List />
                <Said userId="u-2" />
            </>
        );
        await screen.findByText("ready");
        expect(screen.getByText("the words")).toBeTruthy();
        act(() => rememberBlock(block));
        await waitFor(() => expect(screen.queryByText("the words")).toBeNull());
        act(() => forgetBlock("u-2"));
        expect(await screen.findByText("the words")).toBeTruthy();
    });

    it("goes by the server's mark until the list is here, and then by the list", async () => {
        let answer = () => {};
        const held = new Promise<void>((resolve) => (answer = resolve));
        server.use(
            http.get("*/api/v3/blocks/", async () => {
                await held;
                return HttpResponse.json({ blocks: [] });
            })
        );
        show(<Said userId="u-2" mark />);
        expect(screen.queryByText("the words")).toBeNull();
        answer();
        expect(await screen.findByText("the words")).toBeTruthy();
    });

    it("is never there while the switch is off, and nothing is asked", async () => {
        setSafetySwitch(false);
        show(<Said userId="u-2" mark />);
        await new Promise((r) => setTimeout(r, 20));
        expect(screen.getByText("the words")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
        expect(asked).toBe(0);
    });
});

describe("opened rows", () => {
    const sam = { person: { ...viktor, id: "u-3" }, blockedAt: "2026-12-24T02:00:00Z" };
    const open = () => {
        const view = renderHook(() => useOpenedFolds());
        act(() => view.result.current.toggle(["a"], true));
        return view.result;
    };

    it("close when the reader blocks somebody", async () => {
        await loadBlocks("t", "s");
        const folds = open();
        act(() => rememberBlock(sam));
        expect([...folds.current.opened]).toEqual([]);
    });

    it("close when another device blocked somebody", async () => {
        await loadBlocks("t", "s");
        const folds = open();
        server.use(
            http.get("*/api/v3/blocks/", () => HttpResponse.json({ blocks: [block, sam] }))
        );
        await act(() => loadBlocks("t", "s"));
        expect([...folds.current.opened]).toEqual([]);
    });

    it("stay open through the first read of the list, and an unblock", async () => {
        const folds = open();
        await act(() => loadBlocks("t", "s"));
        act(() => forgetBlock("u-2"));
        expect([...folds.current.opened]).toEqual(["a"]);
    });
});

describe("the chat list", () => {
    const chat = (chatType: number) =>
        ({
            chatId: "ch-1",
            chatType,
            lastReadMessageId: "0",
            latestMessage: {
                content: [{ type: "paragraph", content: [{ type: "text", text: "the words" }] }],
                messageId: 1,
                sender: { userId: "u-2", userName: "Viktor Hale" },
                taskId: null,
            },
            latestMessageText: "the words",
        }) as unknown as AllChatProps;

    it("names the person instead of the words, but not in a direct message", async () => {
        show(<ChatListItemMessage chat={chat(2)} />);
        expect(await screen.findByText("Message from Viktor Hale")).toBeTruthy();
        expect(screen.queryByText("the words")).toBeNull();
        cleanup();
        show(<ChatListItemMessage chat={chat(1)} />);
        expect(screen.getByText("the words")).toBeTruthy();
    });
});

describe("reactions", () => {
    const by = (userId: string, emoji: string) =>
        ({
            id: 1,
            emoji,
            sender: { userId, userName: `name ${userId}` },
            tsSent: "",
        }) as unknown as ReactionProps;
    const me = { userId: "u-9" } as UserProps;
    const bar = (reactions: ReactionProps[]) => (
        <BubbleUnderBar
            chatName="general"
            chatType={2}
            dmPartnerUser={me}
            isThread={false}
            message={{ messageIdWithChatId: "m-1" } as MessageProps}
            myself={me}
            numReplies={0}
            reactions={reactions}
            setReactions={vi.fn()}
            setShowEmojiPicker={vi.fn()}
            setUniqueReactionEmojiCount={vi.fn()}
            showUnderBarOption={false}
            socket={null}
        />
    );
    const comment = (reactions: ReactionProps[]) => (
        <ReactionTaskCommentEmojiDisplay
            comment={{ commentId: 1 } as TaskCommentProps}
            myself={me}
            reactions={reactions}
            setReactions={vi.fn()}
            socket={null}
        />
    );

    it.each([
        ["a message", bar],
        ["a task comment", comment],
    ])("of a blocked person are neither drawn nor counted on %s", async (_, draw) => {
        show(draw([by("u-2", "👍"), by("u-3", "👍"), by("u-2", "🎉")]));
        await waitFor(() => expect(screen.queryByText("🎉")).toBeNull());
        expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["👍1"]);
        act(() => forgetBlock("u-2"));
        await waitFor(() =>
            expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["👍2", "🎉1"])
        );
    });
});
