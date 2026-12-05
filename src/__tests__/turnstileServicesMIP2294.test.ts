// MIP-2294: the token travels as `turnstile_token`, only when there is one, and the API's
// refusal is told in the member's language.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requestPasswordReset } from "../features/admin/services/passwordReset";
import { signIn } from "../features/admin/services/signin";
import { signUp } from "../features/admin/services/signup";
import { enFull as en } from "../i18n/locales/en/full";

const post = vi.fn();
vi.mock("../services/api", () => ({ nonAuthApi: () => ({ post }) }));

const refusal = Object.assign(new Error("400"), {
    isAxiosError: true,
    response: { status: 400, data: { code: "human_check_failed" } },
});

beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue({ data: {} });
});

describe("turnstile_token on the three requests", () => {
    it("is sent when there is a token", async () => {
        await signIn("a@b.c", "pw", undefined, "t1");
        await signUp("Pat", "a@b.c", "pw", undefined, undefined, true, "t2");
        await requestPasswordReset("a@b.c", undefined, "t3");
        expect(post.mock.calls.map((c) => c[1].turnstile_token)).toEqual(["t1", "t2", "t3"]);
    });

    it("is left out when there is none", async () => {
        await signIn("a@b.c", "pw");
        await signUp("Pat", "a@b.c", "pw");
        await requestPasswordReset("a@b.c");
        for (const [, body] of post.mock.calls) expect(body).not.toHaveProperty("turnstile_token");
    });

    it("a refused check says so on all three", async () => {
        post.mockRejectedValue(refusal);
        const said: string[] = [];
        const say = (m: string) => said.push(m);
        await signIn("a@b.c", "pw", say);
        await signUp("Pat", "a@b.c", "pw", say);
        await requestPasswordReset("a@b.c", say);
        expect(said).toEqual(Array(3).fill(en.admin.auth.errors.humanCheck));
    });
});
