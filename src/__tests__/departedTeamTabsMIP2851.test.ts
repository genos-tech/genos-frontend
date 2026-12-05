import { beforeEach, describe, expect, it, vi } from "vitest";

import { isTabTeam, rememberTabTeam } from "../features/admin/services/departedTeam";
import { handleMembershipRemoved } from "../services/channel/membershipRemoved";

const removal = (teamId: string) =>
    handleMembershipRemoved({ scope: "team", teamId, projectIds: [], channels: [] });

describe("a removal notice in a second tab (MIP-2851)", () => {
    const assign = vi.fn();
    beforeEach(() => {
        assign.mockClear();
        localStorage.clear();
        vi.stubGlobal("location", { ...window.location, assign });
        rememberTabTeam("team-a");
    });

    it("leaves although the first tab already removed the saved team", () => {
        // The storage event also empties what this tab reads; that must not forget its team.
        rememberTabTeam("");
        removal("team-a");
        expect(assign).toHaveBeenCalledWith("/jointeam");
    });

    it("stays when this browser has moved to another team", () => {
        localStorage.setItem("teamId", "team-b");
        expect(isTabTeam("team-a")).toBe(false);
    });

    it("is not moved by a team it is not on", () => {
        expect(isTabTeam("team-z")).toBe(false);
    });
});
