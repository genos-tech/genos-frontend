import { describe, expect, it } from "vitest";

import { inBarOrder } from "../features/chat/taskCards/barStatuses";

describe("the order of a status bar (MIP-4174)", () => {
    it("draws what is finished first, and an unknown status last", () => {
        const got = inBarOrder(
            ["Open", "WIP", "Blocked", "Pending", "Closed", "Other"],
            (status) => status
        );
        expect(got).toEqual(["Closed", "WIP", "Blocked", "Pending", "Open", "Other"]);
    });
});
