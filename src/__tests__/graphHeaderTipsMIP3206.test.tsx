/**
 * MIP-3206: the two explanations in the task graph header open for the keyboard and a tap, not
 * only under a mouse.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GraphHeaderFacts } from "../features/tasks/diagram/components/GraphHeaderFacts";

vi.mock("../features/tasks/diagram/components/WorkingDaysChip", () => ({
    WorkingDaysChip: () => null,
}));

const health = { tone: "at-risk" as const, actualPct: 25, expectedPct: 40 };
const overview = {
    spanStart: "2026-12-01",
    spanEnd: "2026-12-31",
    spanDays: 31,
    total: 4,
    closed: 1,
    overdueCount: 0,
    dueSoonCount: 0,
    blockedCount: 0,
    sprint: null,
    health,
};

afterEach(() => vi.restoreAllMocks());

const renderFacts = () => {
    const onDialogKey = vi.fn();
    render(
        <CssVarsProvider>
            {/* Stands for the dialog: Escape on an open tooltip must not reach it. */}
            <div onKeyDown={onDialogKey}>
                <GraphHeaderFacts
                    closedToggle={null}
                    headerHealth={health}
                    hostZIndex={1}
                    overview={overview as never}
                    placement="header"
                    projectId={1}
                    workingDays={undefined}
                    graphVerdicts
                />
            </div>
        </CssVarsProvider>
    );
    return { onDialogKey };
};

const verdict = () => screen.getByRole("button", { name: "At risk" });
const marker = () => screen.getByRole("img", { name: "Expected by today: 40%" });

describe.each([
    ["verdict", verdict, "Closed 25% · Expected 40%"],
    ["expected-by-today marker", marker, "Expected by today: 40%"],
] as const)("the %s", (_name, trigger, text) => {
    it("is a Tab stop that says its explanation, and Escape closes only that", async () => {
        // jsdom never matches `:focus-visible`: say this focus came from the keyboard.
        const matches = Element.prototype.matches;
        vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, s) {
            return s === ":focus-visible" ? true : matches.call(this, s);
        });
        const user = userEvent.setup();
        const { onDialogKey } = renderFacts();
        for (let i = 0; i < 3 && document.activeElement !== trigger(); i++) await user.tab();
        expect(document.activeElement).toBe(trigger());
        expect((await screen.findByRole("tooltip")).textContent).toBe(text);

        onDialogKey.mockClear();
        await user.keyboard("{Escape}");
        expect(onDialogKey).not.toHaveBeenCalled();
    });

    it("opens on a tap", async () => {
        const user = userEvent.setup();
        renderFacts();
        await user.pointer({ keys: "[TouchA]", target: trigger() });
        expect((await screen.findByRole("tooltip")).textContent).toBe(text);
    });
});
