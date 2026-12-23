/**
 * MIP-3439: the Inbox counts are the cards with a blue dot.
 *
 * A request card drew its dot until it was answered, while the counts looked at `isRead`. So a
 * request read but not answered had a dot and no number, and one answered but still unread on the
 * server had a number and no dot. One rule now serves the dot, the Unread filter and the counts.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useUnreadItems } from "../features/inbox/unreadFilter";
import { isUnreadItem } from "../features/inbox/utils/inboxItemTypes";
import { useInboxManagement } from "../hooks/inbox/useInboxManagement";
import type { InboxItemProps } from "../types/common";

const popInboxItems = vi.hoisted(() => vi.fn());
vi.mock("../features/inbox/services/popInboxItems", () => ({ popInboxItems }));

const row = (
    itemId: number,
    itemType: number,
    isRead: boolean,
    requestStatus: string = itemType === 0 ? "" : "pending"
): InboxItemProps =>
    ({
        itemId,
        itemType,
        isRead,
        requestStatus,
        itemBody: [],
        tsSent: "2026-12-23T00:00:00Z",
    }) as never;

const counts = async (rows: InboxItemProps[]) => {
    popInboxItems.mockResolvedValue(rows);
    const { result } = renderHook(() => useInboxManagement());
    await waitFor(() => expect(result.current.inboxItems).toHaveLength(rows.length));
    return {
        chip: result.current.unReadInboxItemCount,
        requests: result.current.unReadRequestCount,
        activities: result.current.unReadActivityCount,
    };
};

beforeEach(() => popInboxItems.mockReset());

describe("isUnreadItem", () => {
    it("is 'not read' for an activity, whatever its status says", () => {
        for (const type of [0, 6, 9, 10]) {
            expect(isUnreadItem(row(1, type, false))).toBe(true);
            expect(isUnreadItem(row(1, type, true))).toBe(false);
        }
    });

    it("is 'not answered yet' for a request, read or not", () => {
        for (const type of [1, 2, 3, 4, 5, 7, 8]) {
            expect(isUnreadItem(row(1, type, false, "pending"))).toBe(true);
            expect(isUnreadItem(row(1, type, true, "pending"))).toBe(true);
            expect(isUnreadItem(row(1, type, false, "approved"))).toBe(false);
            expect(isUnreadItem(row(1, type, false, "rejected"))).toBe(false);
        }
    });
});

describe("the counts", () => {
    it("include a request that was read but not answered", async () => {
        expect(await counts([row(1, 1, true), row(2, 2, true), row(3, 10, false)])).toEqual({
            chip: 3,
            requests: 2,
            activities: 1,
        });
    });

    it("leave out an answered request the server still has as unread", async () => {
        expect(await counts([row(1, 5, false, "approved"), row(2, 9, true)])).toEqual({
            chip: 0,
            requests: 0,
            activities: 0,
        });
    });
});

describe("the Unread filter", () => {
    it("lists the same items the counts count", () => {
        const items = [
            row(1, 1, true),
            row(2, 5, false, "approved"),
            row(3, 10, false),
            row(4, 9, true),
        ];
        const { result } = renderHook(() => useUnreadItems(items, true));
        expect(result.current.map((i) => i.itemId)).toEqual([1, 3]);
    });
});
