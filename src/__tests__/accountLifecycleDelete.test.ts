// `deleteAccount` maps the server's "Stripe could not cancel" 503 to its own result (MIP-2287).
// Any other 503 (a proxy, a restart) stays the generic error: nothing says what was deleted.

import { describe, expect, it, vi } from "vitest";

import {
    deleteAccount,
    getAccountDeletionStatus,
} from "../features/admin/services/accountLifecycle";

const api = { get: vi.fn(), delete: vi.fn() };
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
