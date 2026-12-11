/**
 * The create-group dialog is mounted, closed, in the chat sidebar: it asks for the
 * team's connections only once it is open, not on every chat page load.
 */
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useTeamConnections } from "../features/admin/components/team/useTeamConnections";
import { ModalCreateGM } from "../features/chat/components/modals/ModalCreateGM";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/admin/services/popTeamMembers", () => ({
    popTeamMembers: vi.fn().mockResolvedValue([]),
}));
vi.mock("../features/admin/components/team/useTeamConnections", () => ({
    useTeamConnections: vi.fn(() => ({ active: [] })),
}));

const dialog = (open: boolean) => (
    <ModalCreateGM
        {...({
            myself: { teamId: "t1", userId: "u1" },
            open,
            setOpen: vi.fn(),
            useCM: {},
            useTEM: { teamMembers: [] },
            useUISM: {},
            setMyself: vi.fn(),
            socket: null,
        } as unknown as React.ComponentProps<typeof ModalCreateGM>)}
    />
);

describe("ModalCreateGM team connections", () => {
    it("names no team while closed, and the team once open", () => {
        const view = render(dialog(false));
        expect(useTeamConnections).toHaveBeenLastCalledWith("");
        view.rerender(dialog(true));
        expect(useTeamConnections).toHaveBeenLastCalledWith("t1");
    });
});
