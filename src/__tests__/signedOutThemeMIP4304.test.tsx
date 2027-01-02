/** The theme button of the signed-out pages (MIP-4304), in the real `AuthShell`. */
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthShell } from "../features/admin/components/AuthShell";

// The shell fetches the next screen ahead of time; that screen is not what is tested.
vi.mock("../features/admin/authScreens", () => ({ JoinTeam: { preload: vi.fn() } }));

const open = async () => {
    render(
        <MemoryRouter initialEntries={["/signin"]}>
            <Routes>
                <Route element={<AuthShell />}>
                    <Route element={<div />} path="/signin" />
                </Route>
            </Routes>
        </MemoryRouter>
    );
    return document.querySelector<HTMLButtonElement>('[data-screenshot="toggle-mode"]')!;
};

const shown = () => document.documentElement.getAttribute("data-joy-color-scheme");

describe("the theme button, signed out", () => {
    beforeEach(() => localStorage.clear());

    it("changes the theme, both ways", async () => {
        const button = await open();
        expect(shown()).toBe("light");
        await userEvent.click(button);
        expect(shown()).toBe("dark");
        await userEvent.click(button);
        expect(shown()).toBe("light");
    });

    it("keeps the choice over a reload, and hands it to the app", async () => {
        await userEvent.click(await open());
        cleanup();
        await open();
        expect(shown()).toBe("dark");
        // What `ThemePreferenceProvider` reads after sign-in.
        expect(localStorage.getItem("genos-theme-preference")).toBe("dark");
    });
});
