/**
 * MIP-3427: the service that asks the server for a new person's first workspace. A 409 is an
 * answer ("not for this person"), not an error: it raises no toast and is reported as refused.
 * Anything else that is not a made workspace is "failed", so the team page shows its form.
 */
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { startFirstWorkspace } from "../features/admin/services/startFirstWorkspace";

const post = vi.hoisted(() => vi.fn());
vi.mock("../services/api", () => ({
    authApi: (token: string | null) => (token ? { post } : null),
}));

const refusal = (status: number, data: unknown) =>
    new AxiosError("x", "ERR", undefined, undefined, {
        status,
        data,
    } as never);

describe("startFirstWorkspace", () => {
    beforeEach(() => {
        post.mockReset();
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("sends the name, the sample-data choice and the language, with no error toast", async () => {
        post.mockResolvedValue({
            data: { created: true, teamDetails: { teamId: "t1", teamName: "Ana's workspace" } },
        });

        const result = await startFirstWorkspace("tok", "Ana's workspace");

        expect(post).toHaveBeenCalledWith(
            "/team/start/",
            { team_name: "Ana's workspace", with_starter: true, language: "en" },
            { suppressErrorToast: true }
        );
        expect(result).toEqual({
            kind: "created",
            team: { teamId: "t1", teamName: "Ana's workspace" },
        });
    });

    it("reports a 409 as refused, with the server's reason", async () => {
        post.mockRejectedValue(refusal(409, { created: false, reason: "had_team" }));
        expect(await startFirstWorkspace("tok", "x")).toEqual({
            kind: "refused",
            reason: "had_team",
        });
        post.mockRejectedValue(refusal(409, {}));
        expect(await startFirstWorkspace("tok", "x")).toEqual({
            kind: "refused",
            reason: "unknown",
        });
    });

    it.each([
        ["a server error", () => post.mockRejectedValue(refusal(500, {}))],
        ["no answer", () => post.mockRejectedValue(new Error("network"))],
        ["an answer that is not a made workspace", () => post.mockResolvedValue({ data: {} })],
    ])("reports %s as failed", async (_why, arrange) => {
        arrange();
        expect(await startFirstWorkspace("tok", "x")).toEqual({ kind: "failed" });
    });

    it("fails without a token and sends nothing", async () => {
        expect(await startFirstWorkspace(null, "x")).toEqual({ kind: "failed" });
        expect(post).not.toHaveBeenCalled();
    });
});
