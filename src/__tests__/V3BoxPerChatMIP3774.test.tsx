/**
 * The v3 chat composer and thread panel are reused from one chat or thread to the next: what is
 * typed or staged in one stays with it, also when a send finishes after the switch (MIP-3774).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageComposerV3 } from "../features/channel/components/MessageComposerV3";
import { ThreadPanelV3 } from "../features/channel/components/ThreadPanelV3";
import { clearBoxState } from "../features/channel/hooks/useBoxState";
import { channelService } from "../services/channel/channelService";
import { clearAllEditorDrafts, readDraft } from "../utils/editorDraftStorage";
import { harness, lastEditor, typeInto } from "./helpers_composerHarness";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("@blocknote/mantine", async () =>
    (await import("./helpers_composerHarness")).blockNoteMantineMock()
);
vi.mock("@blocknote/react", async (original) => ({
    ...(await original<typeof import("@blocknote/react")>()),
    FormattingToolbarController: () => null,
    SuggestionMenuController: () => null,
}));
vi.mock("../components/editors/HashMention", async (original) => ({
    ...(await original<typeof import("../components/editors/HashMention")>()),
    HashSuggestionMenuController: () => null,
}));
vi.mock("../components/editors/genos/useGenosEditor", async () =>
    (await import("./helpers_composerHarness")).useGenosEditorMock()
);
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));
vi.mock("../services/uploadLimit", () => ({
    resolveUploadLimitBytes: vi.fn(async () => 1024 * 1024),
    invalidateUploadLimit: vi.fn(),
}));
vi.mock("../features/channel/hooks/useChannelThread", async () => {
    const { channelService: service } = await import("../services/channel/channelService");
    return {
        useChannelThread: (channelId: string, rootMessageId: string) => ({
            root: {
                id: rootMessageId,
                sender: { userName: "A" },
                body: [],
                bodyText: "root",
                attachments: [],
                deletedAt: null,
            },
            replies: [],
            replyInThread: (body: unknown[], opts: { bodyText?: string }) =>
                service.send(channelId, body, { ...opts, parentId: rootMessageId }),
            isLoading: false,
            loadFailed: false,
            reload: vi.fn(),
            reloading: false,
        }),
    };
});

const flush = () =>
    act(async () => {
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
    });
const deferred = () => {
    let resolve!: (v: any) => void;
    const promise = new Promise<any>((res) => {
        resolve = res;
    });
    return { promise, resolve };
};
const file = () => new File(["x"], "a.png", { type: "image/png" });
let send: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    harness.reset();
    localStorage.clear();
    clearBoxState();
    vi.clearAllMocks();
    send = vi.spyOn(channelService, "send").mockResolvedValue({ id: "m-1" } as any);
    vi.spyOn(channelService, "uploadAttachment").mockResolvedValue({ id: "att-1" } as any);
    vi.spyOn(channelService, "handleAttachmentAdded").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe("MessageComposerV3 across chats", () => {
    const composer = (channelId: string) => (
        <MessageComposerV3 channelId={channelId} currentUserId="u1" />
    );
    const stage = async () => {
        await act(async () => {
            fireEvent.change(screen.getByTestId("message-composer-v3-file-input"), {
                target: { files: [file()] },
            });
        });
    };
    const staged = () => screen.queryByText("a.png");
    const sendButton = () => screen.getByTestId("message-composer-v3-send") as HTMLButtonElement;
    const text = () => lastEditor().document[0].content[0]?.text;
    const pressSend = async () => {
        await act(async () => {
            fireEvent.click(sendButton());
        });
        await flush();
    };

    it("keeps staged files with the chat they were added in", async () => {
        const view = render(composer("c-1"));
        await stage();
        view.rerender(composer("c-2"));
        expect(staged()).toBeNull();
        expect(sendButton().disabled).toBe(true);
        view.rerender(composer("c-1"));
        expect(staged()).not.toBeNull();
    });

    it("keeps text typed just before a switch", () => {
        const view = render(composer("c-1"));
        typeInto("for c-1", 1);
        view.rerender(composer("c-2"));
        expect(lastEditor().document[0].content).toEqual([]);
        view.rerender(composer("c-1"));
        expect(text()).toBe("for c-1");
    });

    it("does not write the text back once sign-out has cleared the drafts", () => {
        const view = render(composer("c-1"));
        typeInto("unsent", 1);
        clearAllEditorDrafts();
        view.unmount();
        expect(readDraft("v3-channel:c-1")).toBeFalsy();
    });

    it("a send finishing after the switch leaves the other chat's box alone", async () => {
        const ack = deferred();
        send.mockReturnValue(ack.promise);
        const view = render(composer("c-1"));
        typeInto("sent from c-1", 1);
        await pressSend();
        view.rerender(composer("c-2"));
        typeInto("still writing", 1);
        await act(async () => ack.resolve({ id: "m-1" }));
        await flush();
        expect(text()).toBe("still writing");
        view.rerender(composer("c-1"));
        expect(lastEditor().document[0].content).toEqual([]);
    });

    it("coming back while it is still being sent: not sendable twice, emptied on arrival", async () => {
        const ack = deferred();
        send.mockReturnValue(ack.promise);
        const view = render(composer("c-1"));
        typeInto("once", 1);
        await stage();
        await pressSend();
        view.rerender(composer("c-2"));
        view.rerender(composer("c-1"));
        expect(sendButton().disabled).toBe(true);
        await pressSend();
        expect(send).toHaveBeenCalledTimes(1);
        await act(async () => ack.resolve({ id: "m-1" }));
        await flush();
        expect(lastEditor().document[0].content).toEqual([]);
        expect(staged()).toBeNull();
    });
});

describe("ThreadPanelV3 across threads", () => {
    const panel = (root: string) => (
        <ThreadPanelV3 channelId="c-1" rootMessageId={root} onClose={() => {}} />
    );
    const input = () => screen.getByTestId("thread-panel-v3-input") as HTMLInputElement;
    const sendButton = () => screen.getByTestId("thread-panel-v3-send") as HTMLButtonElement;
    const type = (value: string) => fireEvent.change(input(), { target: { value } });
    const stage = async (view: ReturnType<typeof render>) => {
        await act(async () => {
            fireEvent.change(view.container.querySelector('input[type="file"]')!, {
                target: { files: [file()] },
            });
        });
    };

    it("keeps the reply and its files with their thread", async () => {
        const view = render(panel("t-1"));
        type("for t-1");
        await stage(view);
        view.rerender(panel("t-2"));
        expect(input().value).toBe("");
        expect(screen.queryByText("a.png")).toBeNull();
        view.rerender(panel("t-1"));
        expect(input().value).toBe("for t-1");
        expect(screen.queryByText("a.png")).not.toBeNull();
    });

    it("a send finishing after the switch empties only its own thread", async () => {
        const ack = deferred();
        send.mockReturnValue(ack.promise);
        const view = render(panel("t-1"));
        type("sent from t-1");
        await act(async () => {
            fireEvent.click(sendButton());
        });
        view.rerender(panel("t-2"));
        type("still writing");
        view.rerender(panel("t-1"));
        expect(sendButton().disabled).toBe(true);
        view.rerender(panel("t-2"));
        await act(async () => ack.resolve({ id: "m-1" }));
        await flush();
        expect(input().value).toBe("still writing");
        view.rerender(panel("t-1"));
        expect(input().value).toBe("");
    });
});
