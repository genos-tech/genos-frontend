/**
 * MIP-2999: the boot refresh and an open task preview both sync the team roster; one request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usersChannel } from "../db/workers/channels";
import {
    requestTeamRoster,
    resetTeamRosterRequest,
} from "../features/admin/services/requestTeamRoster";
import type { UserProps } from "../types/admin";

vi.mock("../db/workers/channels", () => ({ usersChannel: { request: vi.fn() } }));

const request = vi.mocked(usersChannel.request);
const user = (teamId: string) => ({ teamId, userId: "user-1" }) as UserProps;

beforeEach(() => {
    vi.useFakeTimers();
    resetTeamRosterRequest();
    request.mockReset();
    request.mockResolvedValue([] as never);
});
afterEach(() => vi.useRealTimers());

describe("requestTeamRoster", () => {
    it("joins a sync that started a moment ago, finished or not", async () => {
        const first = requestTeamRoster(user("team-1"), "token");
        await first;
        vi.advanceTimersByTime(3000);
        expect(requestTeamRoster(user("team-1"), "token")).toBe(first);
        expect(request).toHaveBeenCalledTimes(1);
    });

    it("asks again later, and for another team", async () => {
        await requestTeamRoster(user("team-1"), "token");
        await requestTeamRoster(user("team-2"), "token");
        vi.advanceTimersByTime(9000);
        await requestTeamRoster(user("team-2"), "token");
        expect(request).toHaveBeenCalledTimes(3);
    });

    it("does not keep a failed sync", async () => {
        request.mockRejectedValueOnce(new Error("offline"));
        await expect(requestTeamRoster(user("team-1"), "token")).rejects.toThrow("offline");
        await requestTeamRoster(user("team-1"), "token");
        expect(request).toHaveBeenCalledTimes(2);
    });
});
