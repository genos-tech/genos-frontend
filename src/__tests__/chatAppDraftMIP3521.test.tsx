/**
 * A connected app's draft above the chat box (MIP-3521): shown only while the server's switch is
 * on, never written over typed text, never sent by itself, erased only by Discard or by sending
 * the message it was put into.
 */
import { BlockNoteEditor, PartialBlock } from "@blocknote/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    appDraftKey,
    forgetAppDrafts,
    getAppDraft,
    sendWithAppDraft,
} from "../features/chat/appDrafts/appDraftStore";
import { AppDraftStrip } from "../features/chat/appDrafts/AppDraftStrip";
import { draftPreview } from "../features/chat/appDrafts/draftText";
import { extractYYYYMMDDHHMM } from "../utils/dateUtils";

const server = vi.hoisted(() => ({
    on: true,
    listeners: new Set<() => void>(),
    list: vi.fn(),
    discard: vi.fn(),
}));

vi.mock("../services/runtimeConfig/runtimeConfigService", () => ({
    runtimeConfigService: {
        subscribe: (fn: () => void) => {
            server.listeners.add(fn);
            return () => server.listeners.delete(fn);
        },
        getSnapshot: () => ({ config: { chat_drafts: server.on }, isLoaded: true }),
    },
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: { listChatDrafts: server.list, discardChatDraft: server.discard },
}));

const paragraph = (text: string): PartialBlock => ({
    type: "paragraph",
    content: [{ type: "text", text, styles: {} }],
});

const row = (over: Record<string, unknown> = {}) => ({
    id: "d1",
    channel_id: "c1",
    thread_root_id: null,
    body: [paragraph("Yes, before 3 pm.")],
    body_text: "Yes, before 3 pm.",
    app: "claude",
    updated_at: "2026-12-24T05:02:00+00:00",
    expires_at: "2026-12-31T05:02:00+00:00",
    ...over,
});

const texts = (editor: BlockNoteEditor) =>
    editor.document
        .map((b) =>
            Array.isArray(b.content)
                ? b.content.map((c) => ("text" in c ? c.text : "")).join("")
                : ""
        )
        .filter(Boolean);

const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));

const mount = async (editor: BlockNoteEditor, hasText = false) => {
    const view = render(<AppDraftStrip channelId="c1" editor={editor} hasText={hasText} />);
    await flush();
    return view;
};

beforeEach(() => {
    server.on = true;
    server.list.mockReset().mockResolvedValue([row()]);
    server.discard.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
    cleanup();
    forgetAppDrafts();
    localStorage.clear();
});

describe("with the switch off", () => {
    it("shows nothing and asks the server nothing", async () => {
        server.on = false;
        const { container } = await mount(BlockNoteEditor.create());
        window.dispatchEvent(new Event("focus"));
        await flush();
        expect(container.textContent).toBe("");
        expect(server.list).not.toHaveBeenCalled();
    });
});

describe("the strip", () => {
    it("names the app and shows the draft, without touching the box", async () => {
        const editor = BlockNoteEditor.create();
        await mount(editor);
        expect(screen.getByText(/Draft from Claude/)).toBeTruthy();
        expect(screen.getByText("Yes, before 3 pm.")).toBeTruthy();
        expect(texts(editor)).toEqual([]);
    });

    it.each([
        ["yesterday", 1, /Yesterday \d\d:\d\d/],
        ["some days ago", 5, /[A-Z][a-z]{2}\. \d{1,2},\s+\d\d:\d\d/],
    ])("dates a draft from %s as a message of that day is dated", async (_, days, shape) => {
        const at = new Date();
        at.setDate(at.getDate() - days);
        const iso = at.toISOString();
        server.list.mockResolvedValue([row({ updated_at: iso })]);
        const { container } = await mount(BlockNoteEditor.create());
        // The message header's own formatter (MessageBubble).
        const asAMessage = extractYYYYMMDDHHMM(iso);
        expect(asAMessage).toMatch(shape);
        expect(container.textContent).toContain(`Draft from Claude · ${asAMessage}`);
    });

    it("calls an unknown app AI", async () => {
        server.list.mockResolvedValue([row({ app: "" })]);
        await mount(BlockNoteEditor.create());
        expect(screen.getByText(/Draft from AI/)).toBeTruthy();
    });

    it("Use fills an empty box and hides the strip; the draft stays on the server", async () => {
        const editor = BlockNoteEditor.create();
        await mount(editor);
        const view = screen.getByRole("button", { name: "Use" });
        fireEvent.click(view);
        await flush();
        expect(texts(editor)).toEqual(["Yes, before 3 pm."]);
        expect(server.discard).not.toHaveBeenCalled();
    });

    it("Add below keeps the typed words and puts the draft under them", async () => {
        const editor = BlockNoteEditor.create({ initialContent: [paragraph("Morning!")] });
        await mount(editor, true);
        expect(screen.queryByRole("button", { name: "Use" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Add below" }));
        await flush();
        expect(texts(editor)).toEqual(["Morning!", "Yes, before 3 pm."]);
    });

    it("never replaces words typed after the label was drawn", async () => {
        const editor = BlockNoteEditor.create();
        await mount(editor, false);
        editor.replaceBlocks(editor.document, [paragraph("typed just now")]);
        fireEvent.click(screen.getByRole("button", { name: "Use" }));
        await flush();
        expect(texts(editor)).toEqual(["typed just now", "Yes, before 3 pm."]);
    });

    it("Discard removes the strip and erases the draft", async () => {
        await mount(BlockNoteEditor.create());
        fireEvent.click(screen.getByRole("button", { name: "Discard" }));
        await flush();
        expect(screen.queryByText(/Draft from/)).toBeNull();
        expect(server.discard).toHaveBeenCalledWith("d1");
    });

    it("shows a thread's draft only above that thread", async () => {
        server.list.mockResolvedValue([row({ thread_root_id: "t1" })]);
        const { container } = await mount(BlockNoteEditor.create());
        expect(container.textContent).toBe("");
        expect(getAppDraft(appDraftKey("c1", "t1"))?.id).toBe("d1");
    });

    it("picks up a new draft when the window gets focus", async () => {
        server.list.mockResolvedValue([]);
        await mount(BlockNoteEditor.create());
        expect(screen.queryByText(/Draft from/)).toBeNull();
        server.list.mockResolvedValue([row()]);
        window.dispatchEvent(new Event("focus"));
        await flush();
        expect(screen.getByText(/Draft from Claude/)).toBeTruthy();
    });
});

describe("sending", () => {
    const key = appDraftKey("c1");

    const useIt = async () => {
        const editor = BlockNoteEditor.create();
        const view = await mount(editor);
        fireEvent.click(screen.getByRole("button", { name: "Use" }));
        await flush();
        return { editor, view };
    };

    /** What `useChatComposer` does: empty the box first, then call the transport. */
    const send = async (editor: BlockNoteEditor, ok: boolean) => {
        await act(async () => {
            editor.replaceBlocks(editor.document, []);
            await sendWithAppDraft(key, async () => ok);
        });
        await flush();
    };

    it("erases the draft once the message it was put into is sent", async () => {
        const { editor } = await useIt();
        await send(editor, true);
        expect(server.discard).toHaveBeenCalledWith("d1");
        expect(getAppDraft(key)).toBeUndefined();
    });

    it("keeps the draft when the send fails", async () => {
        const { editor } = await useIt();
        await send(editor, false);
        expect(server.discard).not.toHaveBeenCalled();
        expect(getAppDraft(key)?.id).toBe("d1");
    });

    it("offers the draft again when the send throws (a thread's send does)", async () => {
        const { editor } = await useIt();
        await act(async () => {
            editor.replaceBlocks(editor.document, []);
            await expect(
                sendWithAppDraft(key, async () => {
                    throw new Error("no ack");
                })
            ).rejects.toThrow("no ack");
        });
        expect(server.discard).not.toHaveBeenCalled();
        expect(getAppDraft(key)?.id).toBe("d1");
    });

    it("keeps the draft when the message sent did not come from it", async () => {
        await mount(BlockNoteEditor.create());
        await act(async () => {
            await sendWithAppDraft(key, async () => true);
        });
        expect(server.discard).not.toHaveBeenCalled();
    });

    it("offers the draft again when the box is emptied without sending", async () => {
        const { editor } = await useIt();
        await act(async () => {
            editor.replaceBlocks(editor.document, []);
        });
        await flush();
        expect(screen.getByRole("button", { name: "Use" })).toBeTruthy();
        await act(async () => {
            await sendWithAppDraft(key, async () => true);
        });
        expect(server.discard).not.toHaveBeenCalled();
    });
});

describe("the preview", () => {
    it("shows a link with its full address, people by name and list marks", () => {
        expect(
            draftPreview([
                {
                    type: "paragraph",
                    content: [
                        { type: "text", text: "See " },
                        {
                            type: "link",
                            href: "https://example.com/a",
                            content: [{ type: "text", text: "the page" }],
                        },
                        { type: "text", text: ", " },
                        { type: "mention", props: { userName: "Sam" } },
                    ],
                },
                { type: "bulletListItem", content: "one" },
                { type: "numberedListItem", content: "two" },
                { type: "numberedListItem", content: "three" },
            ])
        ).toBe("See the page (https://example.com/a), @Sam\n• one\n1. two\n2. three");
    });
});
