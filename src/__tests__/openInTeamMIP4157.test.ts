// A clicked notification opens its page in the team it is about (MIP-4157).

import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useOpenInTeam } from "../hooks/common/useOpenInTeam";
import type { OtherTeams } from "../hooks/common/useOtherTeams";
import { channelService } from "../services/channel/channelService";
import { openAppUrl } from "../services/notifications/openAppUrl";
import { noteTeamOfLoad, takeTeamOfLoad, teamPageOf } from "../services/notifications/openInTeam";
import type { Team, UserProps } from "../types/admin";

const ITEM = "/workspace/inbox/requests/7";
const OTHER = { teamId: "other", teamName: "Kiosk Works" } as Team;
const myself = { userId: "me", teamId: "home" } as UserProps;

const assign = vi.fn();
const find = vi.fn<OtherTeams["find"]>();
const openIn = vi.fn<OtherTeams["openIn"]>();
const teams: OtherTeams = { list: async () => [OTHER], find, openIn };
const mount = (accessToken: string | null = "token") =>
    renderHook(
        ({ accessToken: token }: { accessToken: string | null }) =>
            useOpenInTeam({ myself, accessToken: token, teams }),
        { initialProps: { accessToken } }
    );
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
const loadWith = (address: string) => {
    window.history.replaceState(null, "", address);
    noteTeamOfLoad();
};
const address = () => window.location.pathname + window.location.search + window.location.hash;

const listed = new Map<string, unknown>();
beforeEach(() => {
    vi.clearAllMocks();
    listed.clear();
    takeTeamOfLoad();
    find.mockResolvedValue(OTHER);
    openIn.mockResolvedValue();
    const real = window.location;
    vi.stubGlobal(
        "location",
        new Proxy({} as Location, {
            get: (_target, key) => (key === "assign" ? assign : Reflect.get(real, key, real)),
        })
    );
    vi.spyOn(channelService, "getSnapshot").mockReturnValue({
        channels: listed,
    } as unknown as ReturnType<typeof channelService.getSnapshot>);
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState(null, "", "/");
});

it("reads the team from an address of the workspace only", () => {
    expect(teamPageOf(`${ITEM}?a=1&team=other#x`)).toEqual({
        teamId: "other",
        path: `${ITEM}?a=1#x`,
    });
    expect(teamPageOf(ITEM)).toBeNull();
    expect(teamPageOf("/plans?team=other")).toBeNull();
});

describe("a click while Genos is open", () => {
    it("changes to the team and opens the page there, without a new load", async () => {
        mount();
        openAppUrl(`${window.location.origin}${ITEM}?team=other`);
        await settled();
        expect(openIn).toHaveBeenCalledWith(OTHER, ITEM);
        expect(assign).not.toHaveBeenCalled();
    });

    it("opens the page as before when its team is open, or the push names none", async () => {
        mount();
        openAppUrl(`${ITEM}?team=home`);
        openAppUrl(ITEM);
        await settled();
        expect(assign.mock.calls).toEqual([[ITEM], [ITEM]]);
        expect(find).not.toHaveBeenCalled();
    });

    it("opens a direct chat in the open team when it is listed there", async () => {
        mount();
        listed.set("c-1", {});
        openAppUrl("/workspace/chat/dm/c-1?team=other");
        await settled();
        expect(assign).toHaveBeenCalledWith("/workspace/chat/dm/c-1");
        expect(openIn).not.toHaveBeenCalled();
    });

    it("leaves a person who is not on that team any more where they are", async () => {
        mount();
        find.mockResolvedValue(null);
        openAppUrl(`${ITEM}?team=left`);
        await settled();
        expect(openIn).not.toHaveBeenCalled();
        expect(assign).not.toHaveBeenCalled();
    });

    it("opens the page in the open team when the teams cannot be read", async () => {
        mount();
        find.mockResolvedValue(undefined);
        openAppUrl(`${ITEM}?team=other`);
        await settled();
        expect(assign).toHaveBeenCalledWith(ITEM);
    });

    it("loads the address with its team where nothing listens, as on a public page", () => {
        openAppUrl(`${ITEM}?team=other`);
        expect(assign).toHaveBeenCalledWith(`${ITEM}?team=other`);
    });
});

describe("a click that loads Genos", () => {
    it("takes the team off the address, and changes to it once the person is known", async () => {
        loadWith(`${ITEM}?team=other`);
        expect(address()).toBe(ITEM);
        const { rerender, unmount } = mount(null);
        await settled();
        expect(openIn).not.toHaveBeenCalled();
        rerender({ accessToken: "token" });
        await settled();
        expect(openIn).toHaveBeenCalledWith(OTHER, ITEM);
        // Once.
        unmount();
        mount();
        await settled();
        expect(openIn).toHaveBeenCalledTimes(1);
    });

    it("changes nothing when its team is open", async () => {
        loadWith(`${ITEM}?team=home`);
        mount();
        await settled();
        expect(address()).toBe(ITEM);
        expect(find).not.toHaveBeenCalled();
        expect(assign).not.toHaveBeenCalled();
    });
});
