/** /docs/quick-start says the first month is free only while the server offers it (MIP-4187). */
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { QUICK_START_COPY } from "../lp/copy/quickStart";
import QuickStartPage from "../lp/QuickStartPage";

const fetchPublicBillingPlans = vi.fn();
vi.mock("../services/billingApi", () => ({
    fetchPublicBillingPlans: () => fetchPublicBillingPlans(),
}));

const open = () =>
    render(
        <MemoryRouter>
            <QuickStartPage />
        </MemoryRouter>
    );

const line = () => screen.queryByText(QUICK_START_COPY.en.freeMonth, { exact: false });

beforeEach(() => {
    localStorage.clear();
    fetchPublicBillingPlans.mockReset();
});

describe("the free month on the quick start page", () => {
    it("is said while it is on offer", async () => {
        fetchPublicBillingPlans.mockResolvedValue({ first_month_offer: true });
        open();
        await waitFor(() => expect(line()).toBeTruthy());
    });

    it.each([{ first_month_offer: false }, null])("is not said otherwise (%o)", async (answer) => {
        fetchPublicBillingPlans.mockResolvedValue(answer);
        open();
        await waitFor(() => expect(fetchPublicBillingPlans).toHaveBeenCalled());
        expect(line()).toBeNull();
    });
});
