// The delete-account confirm dialog says a paid plan ends (MIP-2287): only when the server says
// deleting would end one, and a failed Stripe cancel reads as "try again", not a generic error.

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountSettingsSection } from "../components/layout/AccountSettingsSection";
import {
    deleteAccount,
    getAccountDeletionStatus,
} from "../features/admin/services/accountLifecycle";

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../hooks/common/useSignOut", () => ({ useSignOut: () => vi.fn() }));
vi.mock("../features/admin/services/accountLifecycle", () => ({
    getAccountDeletionStatus: vi.fn(),
    deleteAccount: vi.fn(),
    downloadAccountExport: vi.fn(),
}));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: vi.fn().mockResolvedValue([]),
}));
vi.mock("../services/developerApi", async () => ({
    ...(await vi.importActual<typeof import("../services/developerApi")>(
        "../services/developerApi"
    )),
    listMySecurityEvents: vi.fn().mockResolvedValue({ events: [], nextBefore: null }),
}));

const LINE =
    "Your paid plan ends immediately, and the current period is not refunded. Stripe keeps its record of your payments.";

const openDialog = async (endsPaidPlan: boolean) => {
    vi.mocked(getAccountDeletionStatus).mockResolvedValue({
        canDelete: true,
        requiresPassword: false,
        blockingTeams: [],
        endsPaidPlan,
    });
    render(<AccountSettingsSection />);
    const open = await screen.findByRole("button", { name: "Delete account" });
    fireEvent.click(open);
    return screen.findByRole("alertdialog");
};

beforeEach(() => vi.clearAllMocks());

describe("delete-account dialog and the paid plan", () => {
    it("says the paid plan ends, as one more bullet, when it would", async () => {
        const dialog = await openDialog(true);
        expect(within(dialog).getByText(LINE)).toBeInTheDocument();
        expect(within(dialog).getAllByRole("listitem")).toHaveLength(4);
    });

    it("says nothing about money to a person with no paid plan", async () => {
        const dialog = await openDialog(false);
        expect(within(dialog).queryByText(LINE)).not.toBeInTheDocument();
        expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    });

    it("shows a try-again line when the subscription could not be cancelled", async () => {
        vi.mocked(deleteAccount).mockResolvedValue({ status: "billing_cancel_failed" });
        const dialog = await openDialog(true);
        fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "DELETE" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Delete my account" }));
        expect(
            await screen.findByText(
                "We couldn't cancel your subscription, so your account was not deleted. Try again in a minute."
            )
        ).toBeInTheDocument();
    });
});
