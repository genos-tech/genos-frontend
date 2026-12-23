// MIP-1202: the team menu was a Menu held open with `anchorEl` state. Focus stayed on the
// tile (Arrow keys did nothing) and Escape did not close it. The Dropdown owns open / close now.
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TeamDropdown } from "../features/admin/components/teamDropdown";

const loadMyTeams = vi.fn();
const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigate,
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/admin/services/loadMyTeams", () => ({
    loadMyTeams: (...a: unknown[]) => loadMyTeams(...a),
    membershipTeams: (x: unknown[]) => x,
}));

afterEach(() => {
    cleanup();
    loadMyTeams.mockReset();
});

const mount = () => {
    loadMyTeams.mockResolvedValue([
        { teamId: "t1", teamName: "Alpha" },
        { teamId: "t2", teamName: "Beta" },
    ]);
    render(
        <CssVarsProvider>
            <TeamDropdown
                myself={{ teamName: "Alpha", teamId: "t1", userId: "u" } as never}
                setAvatarUserId={() => {}}
                setMyself={() => {}}
                setOpenUserProfile={() => {}}
                socket={null}
                useCM={{} as never}
                useTEM={{ currentTeam: { teamName: "Alpha" } } as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    );
};

const trigger = () => screen.getByRole("button", { name: /team menu/i });

describe("the team menu, by keyboard", () => {
    it("reads the teams when it opens, and lists them", async () => {
        mount();
        fireEvent.click(trigger());
        expect(await screen.findByText("Beta")).toBeTruthy();
        expect(loadMyTeams).toHaveBeenCalledTimes(1);
    });

    it("takes focus into the menu when it opens", async () => {
        mount();
        fireEvent.click(trigger());
        await screen.findByText("Beta");
        await waitFor(() =>
            expect(document.activeElement?.closest('[role="menu"]')).not.toBeNull()
        );
    });

    it("Escape closes it and focus goes back to the tile", async () => {
        mount();
        fireEvent.click(trigger());
        await screen.findByText("Beta");
        await waitFor(() =>
            expect(document.activeElement?.closest('[role="menu"]')).not.toBeNull()
        );
        fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger()));
    });
});

// MIP-3427: the way back to the team page from inside the app, for joining a colleague's team by
// its id or adding another team. The page must not make a workspace for someone who came to choose.
describe("the team menu's way to the team page", () => {
    it("has a row that opens the team page as a choice", async () => {
        navigate.mockReset();
        mount();
        fireEvent.click(trigger());
        fireEvent.click(await screen.findByRole("menuitem", { name: /join or create a team/i }));
        expect(navigate).toHaveBeenCalledWith("/jointeam", { state: { choose: true } });
    });
});
