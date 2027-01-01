/**
 * "How this project is managed" (MIP-4099): the four numbers, the list behind each, and the way to
 * what the AI changed. Layout is checked by eye in the app.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagedCard } from "../features/tasks/components/dashboard/ManagedCard";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../services/api", () => ({ authApi: () => api }));
vi.mock("../services/runtimeConfig/runtimeConfigService", () => ({
    runtimeConfigService: {
        getSnapshot: () => ({ config: { tidy_report: true } }),
        subscribe: () => () => {},
    },
}));

const COUNTS = {
    days: 7,
    new: { total: 48, ai: 41, people: 7, auto: 0 },
    closed: 52,
    placed: 46,
    to_tidy: 12,
    before: 19,
};

const LIST = {
    version: 2,
    title: "How this project is managed",
    text: "Closed in the last 7 days: 1",
    sections: [
        {
            heading: "Closed",
            items: [
                {
                    text: "DEMO-7 · Export the list",
                    link: "/workspace/tasks/project/3/task/7",
                    kind: "task",
                    display_id: "DEMO-7",
                    title: "Export the list",
                    status: "Closed",
                    task_id: 7,
                },
            ],
        },
    ],
};

const Where = () => <output data-testid="where">{useLocation().search}</output>;

const show = async () => {
    await act(async () => {
        render(
            <CssVarsProvider>
                <MemoryRouter>
                    <ManagedCard projectId={3} teamId="t1" userId="u1" />
                    <Where />
                </MemoryRouter>
            </CssVarsProvider>
        );
    });
};

const press = async (name: RegExp | string) => {
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name }));
    });
};

beforeEach(() => {
    api.get.mockReset();
    api.get.mockImplementation((_url: string, config?: { params?: { list?: string } }) =>
        Promise.resolve({ data: config?.params?.list ? LIST : COUNTS })
    );
});

describe("the card", () => {
    it("says the plain counts of the week", async () => {
        await show();
        expect(api.get).toHaveBeenCalledWith("/task/tidy-card/3/");
        const card = screen.getByTestId("managed-card").textContent;
        for (const said of ["48", "41 by AI, 7 by people", "52", "46/ 48", "12", "was 19"])
            expect(card).toContain(said);
    });

    it("opens the list behind a number, and counts again once it closes", async () => {
        await show();
        await press(/52\s*Closed/);
        expect(api.get).toHaveBeenLastCalledWith("/task/tidy-card/3/", {
            params: { list: "closed" },
        });
        expect(screen.getByRole("dialog").textContent).toContain("Export the list");
        const reads = api.get.mock.calls.length;

        await act(async () => {
            fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        });
        expect(api.get.mock.calls.length).toBe(reads + 1);
        expect(api.get).toHaveBeenLastCalledWith("/task/tidy-card/3/");
    });

    it("goes to what the AI changed in this project", async () => {
        await show();
        await press("What AI changed");
        expect(screen.getByTestId("where").textContent).toContain("view=agent");
        expect(screen.getByTestId("where").textContent).toContain("project=3");
    });

    it("offers to try again when it cannot be read", async () => {
        api.get.mockRejectedValueOnce(new Error("down"));
        await show();
        await press("Try again");
        expect(screen.getByTestId("managed-card").textContent).toContain("41 by AI");
    });
});
