// MIP-3231: a task card pushed into the open project's chat reads the task list again,
// instead of the list waiting for the 60 s change check.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { noteCardMessageUpdated } from "../features/chat/taskCards/installTaskCardSignals";
import { CARD_SETTLE_MS, followTaskCards } from "../features/tasks/services/followTaskCards";
import { emitTaskCardPushed } from "../features/tasks/services/taskEvents";

const channels = new Map<string, { projectId: number | null; legacyChatId: number | null }>([
    ["mine", { projectId: 7, legacyChatId: 7 }],
    ["other", { projectId: 8, legacyChatId: 8 }],
    ["legacy", { projectId: null, legacyChatId: 8 }],
]);
vi.mock("../services/channel/channelService", () => ({
    channelService: { getSnapshot: () => ({ channels }) },
}));

const card = (channelId: string) =>
    noteCardMessageUpdated({ channelId, channelKind: 3, taskId: 44 });

let visibility: DocumentVisibilityState;
let open: number | undefined;
let off: () => void;
const refresh = vi.fn<(projectId: number) => Promise<unknown>>();
const settle = () => vi.advanceTimersByTimeAsync(CARD_SETTLE_MS);

beforeEach(() => {
    vi.useFakeTimers();
    visibility = "visible";
    open = 7;
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    refresh.mockReset().mockResolvedValue(undefined);
    off = followTaskCards({ openProjectId: () => open, refresh });
});

afterEach(() => {
    off();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("followTaskCards", () => {
    it("reads once for a burst of the open project's cards", async () => {
        card("mine");
        card("mine");
        card("mine");
        await settle();
        expect(refresh.mock.calls).toEqual([[7]]);
    });

    it("ignores another project's card and a chat message that is no card", async () => {
        card("other");
        card("legacy");
        noteCardMessageUpdated({ channelId: "mine", channelKind: 1, taskId: 44 });
        noteCardMessageUpdated({ channelId: "mine", channelKind: 3, isThreadReply: true });
        await settle();
        expect(refresh).not.toHaveBeenCalled();
    });

    it("counts a chat it does not know yet as the open project's", async () => {
        card("not-loaded");
        await settle();
        expect(refresh.mock.calls).toEqual([[7]]);
    });

    it("does nothing with no project open", async () => {
        open = undefined;
        card("mine");
        await settle();
        expect(refresh).not.toHaveBeenCalled();
    });

    it("waits for a read already running before the next one", async () => {
        let finish = () => {};
        refresh.mockImplementationOnce(() => new Promise<void>((done) => (finish = done)));
        card("mine");
        await settle();
        card("mine");
        await settle();
        expect(refresh).toHaveBeenCalledTimes(1);
        finish();
        await settle();
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it("queues one read behind a slow one, however many cards arrive", async () => {
        let finish = () => {};
        refresh.mockImplementationOnce(() => new Promise<void>((done) => (finish = done)));
        card("mine");
        await settle();
        for (let i = 0; i < 4; i++) {
            card("mine");
            await settle();
        }
        finish();
        await settle();
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it("keeps reading after a failed read", async () => {
        refresh.mockRejectedValueOnce(new Error("offline"));
        card("mine");
        await settle();
        card("mine");
        await settle();
        expect(refresh).toHaveBeenCalledTimes(2);
    });

    it("reads a hidden tab's cards once, when it is shown again", async () => {
        visibility = "hidden";
        card("mine");
        await settle();
        card("mine");
        await settle();
        expect(refresh).not.toHaveBeenCalled();
        visibility = "visible";
        document.dispatchEvent(new Event("visibilitychange"));
        await settle();
        expect(refresh.mock.calls).toEqual([[7]]);
        // Shown again with nothing new: no read.
        document.dispatchEvent(new Event("visibilitychange"));
        await settle();
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("stops after it is taken down", async () => {
        card("mine");
        off();
        emitTaskCardPushed("mine");
        await settle();
        expect(refresh).not.toHaveBeenCalled();
    });
});
