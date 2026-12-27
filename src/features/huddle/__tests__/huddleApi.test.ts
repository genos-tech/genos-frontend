import { beforeEach, describe, expect, it, vi } from "vitest";

import { authApi } from "../../../services/api";
import { fetchLiveHuddles, requestJoin, requestStay } from "../huddleApi";

vi.mock("../../../services/api", () => ({ authApi: vi.fn() }));

const get = vi.fn();
const post = vi.fn();
const refusal = (status: number, data?: object) => ({ response: { status, data } });

beforeEach(() => {
    get.mockReset();
    post.mockReset();
    vi.mocked(authApi).mockReturnValue({ get, post } as never);
});

describe("fetchLiveHuddles", () => {
    it("404 is a server with huddles off, and shows no error", async () => {
        get.mockRejectedValue(refusal(404));
        await expect(fetchLiveHuddles("t")).resolves.toBe("off");
        expect(get.mock.calls[0][0]).toMatch(/\/api\/v3\/huddles\/live\/$/);
        expect(get.mock.calls[0][1]).toEqual({ suppressErrorToast: true });
    });

    it.each([
        [{ huddles: [] }, true],
        [{ huddles: [], canStart: false }, false],
        [{ huddles: [], canStart: true }, true],
    ])("says whether my plan can start one: %o", async (data, canStart) => {
        get.mockResolvedValue({ data });
        await expect(fetchLiveHuddles("t")).resolves.toMatchObject({ canStart });
    });

    it("any other failure is not 'off'", async () => {
        get.mockRejectedValue(refusal(503));
        await expect(fetchLiveHuddles("t")).rejects.toEqual(refusal(503));
    });
});

describe("requestJoin", () => {
    it.each([
        ["huddle_full", 409],
        ["huddles_unavailable", 503],
        ["huddle_minutes_used", 403],
        ["huddle_total_minutes_used", 403],
        ["huddle_ended", 409],
        ["huddle_demo", 403],
        ["self_chat", 400],
        ["archived", 409],
    ])("reads the server's code %s", async (code, status) => {
        post.mockRejectedValue(refusal(status, { code, maxParticipants: 25 }));
        await expect(requestJoin("t", "c1")).rejects.toMatchObject({ code, maxParticipants: 25 });
        expect(post.mock.calls[0][0]).toMatch(/\/api\/v3\/channels\/c1\/huddle\/join\/$/);
        expect(post.mock.calls[0][2]).toEqual({ suppressErrorToast: true });
    });

    it.each([
        [0, "huddle_not_in_plan"],
        [3000, "huddle_minutes_used"],
    ])("a team with %s minutes a month is told %s", async (monthlyMinutes, code) => {
        post.mockRejectedValue(refusal(403, { code: "huddle_minutes_used", monthlyMinutes }));
        await expect(requestJoin("t", "c1")).rejects.toMatchObject({ code });
    });

    it("with `needsPlan` it is my plan that starts none, not a team without huddles", async () => {
        post.mockRejectedValue(
            refusal(403, { code: "huddle_minutes_used", monthlyMinutes: 0, needsPlan: "core" })
        );
        await expect(requestJoin("t", "c1")).rejects.toMatchObject({ code: "huddle_needs_plan" });
    });

    it.each([
        ["you", "huddle_my_minutes_used"],
        ["starter", "huddle_starter_minutes_used"],
        [undefined, "huddle_total_minutes_used"],
    ])("says whose minutes are used up: %s", async (minutesOf, code) => {
        post.mockRejectedValue(refusal(403, { code: "huddle_total_minutes_used", minutesOf }));
        await expect(requestJoin("t", "c1")).rejects.toMatchObject({ code });
    });

    it.each([
        [refusal(404), "not_in_chat"],
        [refusal(429), "too_many_tries"],
        [refusal(502), "unreachable"],
        [refusal(500), "failed"],
        [refusal(403, { code: "a_new_code" }), "failed"],
        [new Error("Network Error"), "unreachable"],
    ])("without a code we know, by the status (%#)", async (error, code) => {
        post.mockRejectedValue(error);
        await expect(requestJoin("t", "c1")).rejects.toMatchObject({ code });
    });
});

describe("requestStay", () => {
    it("asks for the huddle's stay route, and shows no error of its own", async () => {
        post.mockResolvedValue({ status: 204 });
        await expect(requestStay("t", "h1")).resolves.toBeUndefined();
        expect(post.mock.calls[0][0]).toMatch(/\/api\/v3\/huddles\/h1\/stay\/$/);
        expect(post.mock.calls[0][2]).toMatchObject({ suppressErrorToast: true });
    });

    it("fails when the server did not take it, also one without the route", async () => {
        post.mockRejectedValue(refusal(404));
        await expect(requestStay("t", "h1")).rejects.toEqual(refusal(404));
    });
});
