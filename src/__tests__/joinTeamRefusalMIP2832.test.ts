/** MIP-2832: only a refusal with no access left means "departed". */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { joinTeam } from "../features/admin/services/joinTeam";
import { authApi } from "../services/api";

vi.mock("../services/api", () => ({ authApi: vi.fn() }));

const post = vi.fn();
const refusal = (data: object) =>
    Object.assign(new Error("403"), { isAxiosError: true, response: { status: 403, data } });

beforeEach(() => {
    post.mockReset();
    vi.mocked(authApi).mockReturnValue({ post } as never);
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("joinTeam refused", () => {
    it("says so when nothing of theirs is left", async () => {
        post.mockRejectedValue(refusal({ has_access: false }));
        expect(await joinTeam("t", "team", "me")).toEqual({ refused: true });
    });

    it("never treats a fresh guest as departed", async () => {
        post.mockRejectedValue(refusal({ has_access: true }));
        const message = vi.fn();
        expect(await joinTeam("t", "team", "me", message, true)).toBeUndefined();
        expect(message).not.toHaveBeenCalled();
        expect(post.mock.calls[0][2]).toEqual({ suppressErrorToast: true });
    });
});
