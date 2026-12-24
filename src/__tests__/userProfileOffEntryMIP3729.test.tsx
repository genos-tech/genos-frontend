/**
 * The person's profile is not part of the first load, and behaves as it did when it was (MIP-3729).
 */
import type { ComponentProps } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UserProfile } from "../features/admin/components/modals/userProfileDialog";

vi.mock("../features/admin/components/modals/ModalUserProfile", () => ({
    UserProfile: ({ openUserProfile }: { openUserProfile: boolean }) => (
        <span>{openUserProfile ? "profile open" : "profile closed"}</span>
    ),
}));

afterEach(cleanup);

const props = (open: boolean) =>
    ({
        openUserProfile: open,
        setOpenUserProfile: () => {},
    }) as unknown as ComponentProps<typeof UserProfile>;

describe("UserProfile", () => {
    it("draws nothing until asked for, then stays mounted when closed", async () => {
        const view = render(<UserProfile {...props(false)} />);
        expect(view.container.innerHTML).toBe("");

        view.rerender(<UserProfile {...props(true)} />);
        expect(await screen.findByText("profile open")).toBeTruthy();

        view.rerender(<UserProfile {...props(false)} />);
        expect(screen.getByText("profile closed")).toBeTruthy();
    });
});
