/**
 * MIP-3845: the app asked for the open agent questions 5 times at every start, once for each list
 * the inbox put in its state. Counts the requests.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useInboxManagement } from "../hooks/inbox/useInboxManagement";
import type { InboxItemProps } from "../types/common";

const get = vi.fn();
const stored = vi.fn<() => Promise<InboxItemProps[]>>();
vi.mock("../services/api", () => ({ authApi: () => ({ get, post: vi.fn() }) }));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));
vi.mock("../features/inbox/services/popInboxItems", () => ({ popInboxItems: () => stored() }));

const row = (itemId: number, sentFromNow: number): InboxItemProps => ({
    itemId,
    itemBody: [],
    itemType: 6,
    isRead: false,
    requestStatus: "pending",
    tsSent: new Date(Date.now() + sentFromNow).toISOString(),
});

beforeEach(() => {
    get.mockReset();
    get.mockResolvedValue({ data: { questions: [], count: 0 } });
    stored.mockReset();
});

describe("the open agent questions, per start", () => {
    it("asks once while the inbox fills, and again when something new reaches it", async () => {
        const old = [row(1, -60_000), row(2, -3_600_000)];
        stored.mockResolvedValue(old);
        const { result } = renderHook(() => useInboxManagement("t1"));
        await waitFor(() => expect(result.current.inboxItems).toHaveLength(2));

        // What a start does: the list is emptied, read again, and written by the resync.
        act(() => result.current.setInboxItems([]));
        await act(() => result.current.funcSetInboxItems());
        act(() => result.current.setInboxItems([...old]));
        expect(get).toHaveBeenCalledTimes(1);

        const fresh = row(3, 1_000);
        act(() => result.current.setInboxItems([fresh, ...old]));
        await waitFor(() => expect(get).toHaveBeenCalledTimes(2));

        // The same rows handed over again are no news; the same row sent again is.
        act(() => result.current.setInboxItems([{ ...fresh }, ...old]));
        expect(get).toHaveBeenCalledTimes(2);
        act(() => result.current.setInboxItems([row(3, 2_000), ...old]));
        await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
    });
});
