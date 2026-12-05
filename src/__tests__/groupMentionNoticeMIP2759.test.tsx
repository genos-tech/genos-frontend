import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NonMemberMentionSnackbar } from "../components/layout/NonMemberMentionSnackbar";
import { notifyNonMemberMentions } from "../services/nonMemberMentionBus";
import { UserProps } from "../types/admin";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));

const report = (over: object) => ({
    nonMemberMentions: {
        scopeKind: "channel",
        scopeId: "c-1",
        scopeName: "design-chat",
        users: [
            { userId: "u1", userName: "Aya" },
            { userId: "u2", userName: "Ben" },
        ],
        ...over,
    },
});

const show = (over: object) => {
    render(<NonMemberMentionSnackbar myself={{} as UserProps} socket={null} />);
    act(() => notifyNonMemberMentions(report(over), { fromMessage: true }));
};

describe("group mention skipped notice (MIP-2759)", () => {
    afterEach(() => vi.clearAllMocks());

    it("names who was not notified and offers the add", () => {
        show({ canAdd: true });

        expect(screen.getByText(/Aya, Ben weren't notified/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add to channel" })).toBeInTheDocument();
    });

    it("offers no add to someone who may not add members", () => {
        show({ canAdd: false, scopeName: "" });

        expect(screen.getByText(/not in this chat/)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Add/ })).toBeNull();
        expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
    });
});
