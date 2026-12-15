import { describe, expect, it, vi } from "vitest";

import { claimTodoScheduleDay } from "../features/chat/components/todo/services/todoSchedules";

const post = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ post }) }));

describe("claimTodoScheduleDay", () => {
    // Without the flag the api only marks the day, and a page that stops before its own
    // create request loses that day's to-do (MIP-3052).
    it("asks the server to create the to-do with the claim", async () => {
        post.mockResolvedValue({ data: { claimed: true, item: null } });
        await claimTodoScheduleDay("token", 5, "2026-12-15");
        expect(post).toHaveBeenCalledWith("/todo/schedules/5/claim/", {
            date: "2026-12-15",
            create_item: true,
        });
    });
});
