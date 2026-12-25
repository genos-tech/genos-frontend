// `deleteAccount` maps the server's "Stripe could not cancel" 503 to its own result (MIP-2287).
// Any other 503 (a proxy, a restart) stays the generic error: nothing says what was deleted.

import { describe, expect, it, vi } from "vitest";

import {
    deleteAccount,
    downloadAccountExport,
    getAccountDeletionStatus,
} from "../features/admin/services/accountLifecycle";

const api = { get: vi.fn(), delete: vi.fn(), post: vi.fn() };
vi.mock("../services/api", () => ({ authApi: () => api }));

const refusal = (status: number, data: unknown) => ({ response: { status, data } });

describe("account deletion service", () => {
    it("names the failed subscription cancel", async () => {
        api.delete.mockRejectedValueOnce(refusal(503, { code: "subscription_cancel_failed" }));
        expect(await deleteAccount("t", "")).toEqual({ status: "billing_cancel_failed" });
    });

    it("leaves another 503 generic", async () => {
        api.delete.mockRejectedValueOnce(refusal(503, "<html>"));
        expect(await deleteAccount("t", "")).toEqual({ status: "error" });
    });

    it("reads ends_paid_plan, and treats an older server as no paid plan", async () => {
        const wire = { can_delete: true, requires_password: false, blocking_teams: [] };
        api.get.mockResolvedValueOnce({ data: { ...wire, ends_paid_plan: true } });
        expect((await getAccountDeletionStatus("t"))?.endsPaidPlan).toBe(true);
        api.get.mockResolvedValueOnce({ data: wire });
        expect((await getAccountDeletionStatus("t"))?.endsPaidPlan).toBe(false);
    });
});

describe("account download service", () => {
    const refusedFile = (status: number, body: string) => refusal(status, new Blob([body]));

    it("sends the proof of a password and saves the file", async () => {
        const save = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
        URL.createObjectURL = vi.fn(() => "blob:made-up");
        URL.revokeObjectURL = vi.fn();
        api.post.mockResolvedValueOnce({ data: "{}" });
        expect(await downloadAccountExport("t", "proof")).toEqual({ status: "ok" });
        expect(api.post).toHaveBeenCalledWith(
            "/user/account/export/",
            { recent_auth_token: "proof" },
            { responseType: "blob", suppressErrorToast: true }
        );
        expect(save).toHaveBeenCalledTimes(1);
        save.mockRestore();
    });

    it.each([
        ["recent_auth_required", true],
        ["recent_passkey_required", "passkey"],
        ["recent_signin_required", "signin"],
    ])("reads %s out of the refused file", async (code, ask) => {
        api.post.mockRejectedValueOnce(refusedFile(403, JSON.stringify({ code })));
        expect(await downloadAccountExport("t", undefined)).toEqual({
            status: "recent_auth",
            ask,
        });
    });

    it("leaves any other failure generic", async () => {
        for (const error of [
            refusedFile(403, "<html>"),
            refusedFile(429, "{}"),
            new Error("offline"),
        ]) {
            api.post.mockRejectedValueOnce(error);
            expect(await downloadAccountExport("t", undefined)).toEqual({ status: "error" });
        }
    });
});
