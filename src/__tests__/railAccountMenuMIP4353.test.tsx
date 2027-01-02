/**
 * MIP-4353: Settings, History and Sign out moved from the menu's tiles to the menu behind your
 * picture, with My profile. It is a real menu button, so it opens and moves with the keyboard
 * and says what it is to a screen reader.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RailAccountMenu } from "../components/layout/RailAccountMenu";
import { HIDEABLE_SIDEBAR_ITEMS } from "../hooks/common/useSidebarVisibility";

vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => <span>K</span> }));
vi.mock("../components/ui/avatars/AvatarContext", () => ({ useUserProfile: () => undefined }));
vi.mock("../features/admin/components/modals/ModalUserProfile", () => ({
    UserProfile: ({ isYou }: { isYou: boolean }) => <div>{isYou ? "my own profile" : "no"}</div>,
}));

afterEach(cleanup);

const mount = () => {
    const onOpenSettings = vi.fn();
    const onOpenHistory = vi.fn();
    const onSignOut = vi.fn();
    render(
        <CssVarsProvider>
            <RailAccountMenu
                myself={{ userId: "me", userName: "Kim" } as never}
                setMyself={() => {}}
                socket={null}
                useCM={{} as never}
                useUISM={{} as never}
                onOpenSettings={onOpenSettings}
                onOpenHistory={onOpenHistory}
                onSignOut={onSignOut}
            />
        </CssVarsProvider>
    );
    return { onOpenSettings, onOpenHistory, onSignOut };
};
const picture = () => screen.getByRole("button", { name: "Your menu" });
const row = (name: RegExp) => screen.getByRole("menuitem", { name });

describe("the menu behind your picture", () => {
    it("is a menu button that holds My profile, Settings, History and Sign out, in that order", async () => {
        mount();
        expect(picture()).toHaveAttribute("aria-haspopup", "menu");
        expect(picture()).toHaveAttribute("aria-expanded", "false");
        await userEvent.click(picture());
        expect(picture()).toHaveAttribute("aria-expanded", "true");
        const rows = screen.getAllByRole("menuitem").map((item) => item.textContent);
        expect(rows).toHaveLength(4);
        expect(rows[0]).toBe("My profile");
        expect(rows[1]).toBe("Settings");
        // History's row also prints its shortcut.
        expect(rows[2]).toMatch(/^History.+/);
        expect(rows[3]).toBe("Sign out");
    });

    it.each([
        [/^Settings/, "onOpenSettings"],
        [/^History/, "onOpenHistory"],
        [/^Sign out/, "onSignOut"],
    ] as const)("%s does its job and closes the menu", async (name, handler) => {
        const handlers = mount();
        await userEvent.click(picture());
        await userEvent.click(row(name));
        expect(handlers[handler]).toHaveBeenCalledTimes(1);
        expect(picture()).toHaveAttribute("aria-expanded", "false");
    });

    it("My profile opens your own profile", async () => {
        mount();
        await userEvent.click(picture());
        await userEvent.click(row(/^My profile/));
        expect(await screen.findByText("my own profile")).toBeInTheDocument();
    });

    it("opens from the keyboard, moves with the arrows and closes back to the picture", async () => {
        const { onOpenSettings } = mount();
        act(() => picture().focus());
        await userEvent.keyboard("{Enter}");
        expect(picture()).toHaveAttribute("aria-expanded", "true");
        await userEvent.keyboard("{ArrowDown}{Enter}");
        expect(onOpenSettings).toHaveBeenCalledTimes(1);
        await userEvent.keyboard("{Enter}{Escape}");
        expect(picture()).toHaveAttribute("aria-expanded", "false");
        expect(picture()).toHaveFocus();
    });

    it("what Settings lets a person hide is what the menu's tiles hold, as before", () => {
        // Settings, History and Sign out were never in the stored choice, so nobody's choice
        // names a row that has moved.
        expect([...HIDEABLE_SIDEBAR_ITEMS]).toEqual(["inbox", "chats", "tasks", "notes", "todo"]);
    });
});
