/** MIP-3076: no list shows a milestone's description, so none asks for it. */
import { describe, expect, it, vi } from "vitest";

import { loadProjectMilestones } from "../features/tasks/sprint-milestone/services/loadProjectMilestones";

const get = vi.hoisted(() => vi.fn(async (_url: string) => ({ data: { milestones: [] } })));
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));

describe("loadProjectMilestones", () => {
    it("asks for the list without descriptions", async () => {
        await loadProjectMilestones(7, "token", { statuses: ["Open"] });
        const url = new URL(get.mock.calls[0][0], "http://x");
        expect(url.searchParams.get("without")).toBe("description");
        expect(url.searchParams.get("project_id")).toBe("7");
    });
});
