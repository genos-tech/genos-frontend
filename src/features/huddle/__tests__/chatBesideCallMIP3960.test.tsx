import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../../../components/ui/avatars/AvatarContext";
import { channelService } from "../../../services/channel/channelService";
import { ChannelKind, Message } from "../../../types/channel";
import { ChatTab } from "../chat/ChatTab";
import { linesOf } from "../chat/plainBody";
import { firstUnread, readUpTo } from "../chat/reading";
import type { HuddleApp } from "../huddleApp";

vi.mock("../liveHuddles", () => ({ huddleSession: () => ({ userId: "me", accessToken: "t" }) }));

const row = (id: string, from = "ann") => ({ id, sender: { userId: from } });
const rows = [row("a"), row("b"), row("c"), row("d", "me"), row("e")];
const counts = (r: { sender: { userId: string } | null }) => r.sender?.userId !== "me";
const saved = () => true;

describe("how far the chat is marked read", () => {
    it("starts after the last read message", () => {
        expect(firstUnread(rows, "b", 3, counts)).toBe(2);
    });
    it("counts back the unread ones when the mark is not listed", () => {
        expect(firstUnread(rows, "older", 2, counts)).toBe(2);
        expect(firstUnread(rows, null, 0, counts)).toBe(rows.length);
    });
    it("says so when more are unread than are listed", () => {
        expect(firstUnread(rows, "older", 9, counts)).toBe(-1);
        expect(readUpTo(rows, -1, new Set(["a", "b", "c", "e"]), "me", saved)).toBeNull();
    });
    it("goes only as far as everything was shown", () => {
        expect(readUpTo(rows, 1, new Set(["c", "e"]), "me", saved)).toBeNull();
        expect(readUpTo(rows, 1, new Set(["b", "e"]), "me", saved)).toBe("b");
        // My own message needs no showing.
        expect(readUpTo(rows, 1, new Set(["b", "c"]), "me", saved)).toBe("d");
    });
});

describe("a message in the narrow chat", () => {
    it("keeps lines, mentions and web links, and no other address", () => {
        const body = [
            {
                content: [
                    { type: "text", text: "hi " },
                    { type: "mention", props: { userName: "Ann" } },
                ],
            },
            {
                content: [
                    { type: "link", href: "https://example.com", content: [{ text: "ok" }] },
                    { type: "link", href: "javascript:alert(1)", content: [{ text: "no" }] },
                ],
            },
        ];
        expect(linesOf(body, "")).toEqual([
            [{ text: "hi " }, { text: "@Ann", mention: true }],
            [
                { text: "ok", href: "https://example.com" },
                { text: "no", href: undefined },
            ],
        ]);
    });
    it("shows the text of a message it cannot draw", () => {
        expect(linesOf([{ type: "table", content: {} }], "x\ny")).toEqual([
            [{ text: "x" }],
            [{ text: "y" }],
        ]);
    });
});

const message = (id: string, seq: number): Message =>
    ({
        id: `00000000-0000-4000-8000-00000000000${id}`,
        channelId: "c1",
        sender: { userId: "ann", userName: "Ann" },
        seq,
        body: [],
        bodyText: `message ${id}`,
        attachments: [],
        metadata: {},
        mentions: [],
        reactions: [],
        isThreadReply: false,
        deletedAt: null,
        taskId: null,
        displayId: null,
        tsSent: `2026-12-26T00:00:0${seq}Z`,
    }) as unknown as Message;

const ids = ["1", "2", "3", "4"].map((id, i) => message(id, i + 1));
const app = { myself: { teamId: "t" }, open: vi.fn(), notes: [] } as unknown as HuddleApp;

/** Each row is 100px high in a list 200px high: what is scrolled to is what is on screen. */
const layOut = () =>
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
        this: HTMLElement
    ) {
        const list = this.closest<HTMLElement>('[role="log"]');
        if (this === list) return { top: 0, bottom: 200, height: 200 } as DOMRect;
        const at = list ? [...list.querySelectorAll("[data-row]")].indexOf(this) : 0;
        const top = at * 100 - (list?.scrollTop ?? 0);
        return { top, bottom: top + 100, height: 100 } as DOMRect;
    });

const show = (kind = ChannelKind.GM) => {
    const channel = { id: "c1", kind, unreadCount: 3, projectId: 1 };
    const snapshot = {
        channels: new Map([["c1", channel]]),
        messagesByChannel: new Map([["c1", ids]]),
        cursorsByChannel: new Map([["c1", { lastReadMessageId: ids[0].id }]]),
        retentionByChannel: new Map(),
        syncFailedByChannel: new Set(),
        membersByChannel: new Map(),
        flagByMessageId: new Map(),
        hydrated: true,
    };
    vi.spyOn(channelService, "getSnapshot").mockReturnValue(snapshot as never);
    return render(
        <CssVarsProvider>
            <AvatarContextProvider value={{ teamMemberProfiles: {} } as never}>
                <ChatTab app={app} channelId="c1" chatName="release" />
            </AvatarContextProvider>
        </CssVarsProvider>
    );
};
const settle = () => act(async () => {});
let marked: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}
            disconnect() {}
        }
    );
    vi.spyOn(channelService, "syncChannel").mockResolvedValue();
    vi.spyOn(channelService, "subscribeChannel").mockResolvedValue(undefined);
    marked = vi.spyOn(channelService, "markRead").mockResolvedValue(undefined);
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("the chat beside the call", () => {
    it("opens at the first unread message and marks read only what is on screen", async () => {
        layOut();
        show();
        await settle();
        // Rows 2 and 3 are on screen; row 4 is below.
        expect(marked.mock.calls.map((call: unknown[]) => call[1])).toEqual([ids[2].id]);

        const list = screen.getByRole("log");
        list.scrollTop = 200;
        fireEvent.scroll(list);
        expect(marked).toHaveBeenLastCalledWith("c1", ids[3].id);
    });

    it("marks nothing before the history is in", async () => {
        layOut();
        vi.mocked(channelService.syncChannel).mockReturnValue(new Promise(() => {}));
        show();
        await settle();
        expect(marked).not.toHaveBeenCalled();
    });

    it("sends with Enter and keeps the text when that fails", async () => {
        const send = vi.spyOn(channelService, "send").mockRejectedValue(new Error("no"));
        show();
        const box = screen.getByRole("textbox", { name: "Message release…" });
        fireEvent.change(box, { target: { value: "one\ntwo" } });
        fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
        expect(send).not.toHaveBeenCalled();
        fireEvent.keyDown(box, { key: "Enter" });
        await settle();
        expect(send).toHaveBeenCalledWith(
            "c1",
            [
                { type: "paragraph", content: [{ type: "text", text: "one", styles: {} }] },
                { type: "paragraph", content: [{ type: "text", text: "two", styles: {} }] },
            ],
            { bodyText: "one\ntwo" }
        );
        expect(box).toHaveProperty("value", "one\ntwo");
    });

    it("has no box in a project chat, as the chat itself has none", async () => {
        show(ChannelKind.PM);
        await settle();
        expect(screen.queryByRole("textbox")).toBeNull();
    });
});
