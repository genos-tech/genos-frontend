/**
 * An accepted share is in the person's lists at once (MIP-3240). The Approve button answers over
 * HTTP, so nothing but the card itself can say that a list has grown.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useInboxResponse } from "../features/inbox/components/useInboxResponse";
import { announceShareAccepted } from "../features/inbox/shareAcceptedEvent";
import { useShareAcceptedRefresh } from "../hooks/inbox/useShareAcceptedRefresh";
import type { InboxItemProps } from "../types/common";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

const respondToExternalShare = vi.fn();
vi.mock("../features/admin/services/teamConnections", () => ({
    respondToExternalShare: (...args: unknown[]) => respondToExternalShare(...args),
    respondToTeamConnection: vi.fn(),
}));
vi.mock("../features/admin/services/addInboxItem", () => ({
    addInboxItem: vi.fn().mockResolvedValue(undefined),
}));

const loaders = () => ({ projects: vi.fn(), chats: vi.fn(), noteFolders: vi.fn() });

const card = (objectType: string) =>
    ({
        itemId: 1,
        itemType: 8,
        requestStatus: "pending",
        itemOptionals: { grant_id: "g-1", object_type: objectType },
    }) as unknown as InboxItemProps;

/** The card's answer and `App`'s listener, together. */
const answer = async (objectType: string, how: "approve" | "reject") => {
    const lists = loaders();
    renderHook(() => useShareAcceptedRefresh(lists));
    const { result } = renderHook(() => useInboxResponse(card(objectType), undefined, null));
    act(() => result.current[how]());
    await waitFor(() => expect(result.current.isHandled || result.current.error).toBeTruthy());
    return lists;
};

const called = (lists: ReturnType<typeof loaders>) =>
    Object.entries(lists)
        .filter(([, fn]) => fn.mock.calls.length > 0)
        .map(([name]) => name);

describe("accepting a share", () => {
    beforeEach(() => {
        // Braces: a returned mock would be run as the teardown.
        respondToExternalShare.mockReset().mockResolvedValue(true);
    });

    it.each([
        ["project", ["projects", "chats"]],
        ["channel", ["chats"]],
        ["note_folder", ["noteFolders"]],
    ])("reads the lists a %s belongs to", async (objectType, expected) => {
        expect(called(await answer(objectType, "approve"))).toEqual(expected);
    });

    it("reads nothing when the share is declined", async () => {
        expect(called(await answer("project", "reject"))).toEqual([]);
    });

    it("reads nothing when the server refuses the answer", async () => {
        respondToExternalShare.mockImplementation((_t, _g, _a, setError) => {
            setError("refused");
            return Promise.resolve(false);
        });
        expect(called(await answer("project", "approve"))).toEqual([]);
    });

    it("ignores a kind it does not know, and stops listening when unmounted", () => {
        const lists = loaders();
        const { unmount } = renderHook(() => useShareAcceptedRefresh(lists));
        announceShareAccepted("calendar");
        unmount();
        announceShareAccepted("project");
        expect(called(lists)).toEqual([]);
    });
});
