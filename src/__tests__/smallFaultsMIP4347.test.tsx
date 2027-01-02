/**
 * MIP-4347: small wording and label faults.
 */
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CreditBalance } from "../components/layout/settings/CreditBalance";
import { InfoTip } from "../components/ui/InfoTip";
import { AuthProvider } from "../context/AuthContext";
import { I18nProvider } from "../i18n";
import type { CreditsBlock } from "../services/agentApi";

const refreshSession = vi.fn().mockResolvedValue({ kind: "unauthenticated" });
vi.mock("../services/refreshSession", () => ({
    refreshSession: (...args: unknown[]) => refreshSession(...args),
}));

const inDays = (n: number): string => {
    const d = new Date();
    d.setUTCHours(12, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString();
};

const balance = (over: Partial<CreditsBlock>) =>
    render(
        <I18nProvider>
            <CreditBalance
                credits={{
                    unlimited: false,
                    balance: 1,
                    limit: 3,
                    used: 2,
                    period_end_iso: inDays(30),
                    per_request_max: 5,
                    ...over,
                }}
            />
        </I18nProvider>
    );

describe("the credits warning", () => {
    it.each([
        [30, "Your AI credits reset in 30 days."],
        [1, "Your AI credits reset tomorrow."],
        [0, "Your AI credits reset today."],
    ])("reads as one sentence (%i days)", (days, sentence) => {
        balance({ period_end_iso: inDays(days) });
        expect(screen.getByText(/Running low/).textContent).toContain(sentence);
    });

    it("is not shown while nothing is used", () => {
        balance({ balance: 3, used: 0 });
        expect(screen.queryByText(/Running low/)).toBeNull();
    });
});

describe("an info button", () => {
    it("has the tooltip's label as its name", () => {
        render(
            <InfoTip
                control={<button type="button">i</button>}
                label="About this question"
                title="x"
            />
        );
        expect(screen.getByRole("button", { name: "About this question" })).toBeTruthy();
    });
});

describe("the link in the sign-up email", () => {
    afterEach(() => window.history.pushState({}, "", "/"));

    it("does not ask for a session, so the page is not replaced by sign-in", async () => {
        window.history.pushState({}, "", "/verify-email?token=t");
        render(<AuthProvider>ok</AuthProvider>);
        await act(async () => {});
        expect(refreshSession).not.toHaveBeenCalled();
    });
});
