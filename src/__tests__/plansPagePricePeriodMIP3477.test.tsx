/**
 * MIP-3477: each paid price on /plans says it is per month, and the page says a team plan is
 * paid for each member. A column with no monthly price says neither.
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PlansPage from "../lp/PlansPage";
import { fetchPublicBillingPlans, type BillingPlans } from "../services/billingApi";

vi.mock("../services/billingApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/billingApi")>()),
    fetchPublicBillingPlans: vi.fn(),
}));

const price = (amount: number) => ({ amount, currency: "usd", interval: "month" });

const plans = (paid: boolean): BillingPlans =>
    ({
        billing_enabled: paid,
        tiers: (["free", "core", "pro", "max", "enterprise"] as const).map((tier, i) => ({
            tier,
            price: paid && i < 4 ? price(i * 1000) : null,
            purchasable: paid && i > 0 && i < 4,
            contact_sales: tier === "enterprise",
            limits: {},
        })),
    }) as unknown as BillingPlans;

const TEAM = {
    en: "On a team plan, the price is paid for each member.",
    ja: "チームプランでは、メンバー1人ごとにこの料金がかかります。",
};

const renderPlans = async (path: string) => {
    const view = render(
        <MemoryRouter initialEntries={[path]}>
            <PlansPage />
        </MemoryRouter>
    );
    await screen.findByRole("table");
    return view;
};

const columns = (container: HTMLElement) =>
    Array.from(container.querySelectorAll("thead th.lp-plans__tier")).map(
        (th) => th.textContent ?? ""
    );

beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/plans");
});

describe.each([
    ["en", "/ month"],
    ["ja", "/ 月"],
] as const)("/plans price period (%s)", (lang, period) => {
    beforeEach(() => {
        if (lang === "ja") localStorage.setItem("genos-locale", "ja");
    });

    it("says per month under each paid price and nowhere else", async () => {
        vi.mocked(fetchPublicBillingPlans).mockResolvedValue(plans(true));
        const { container } = await renderPlans("/plans");
        await vi.waitFor(() => expect(columns(container)[1]).toContain(period));
        const [free, core, pro, max, enterprise] = columns(container);
        for (const column of [core, pro, max]) expect(column).toContain(period);
        expect(free).not.toContain(period);
        expect(enterprise).not.toContain(period);
    });

    it("says a team plan is paid for each member", async () => {
        vi.mocked(fetchPublicBillingPlans).mockResolvedValue(plans(true));
        await renderPlans("/plans");
        expect(await screen.findByText(TEAM[lang])).toBeInTheDocument();
    });

    it("says neither when there are no prices", async () => {
        vi.mocked(fetchPublicBillingPlans).mockResolvedValue(plans(false));
        const { container } = await renderPlans("/plans");
        for (const column of columns(container)) expect(column).not.toContain(period);
        expect(screen.queryByText(TEAM[lang])).not.toBeInTheDocument();
    });
});
