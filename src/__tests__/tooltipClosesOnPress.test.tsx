import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AppTooltip } from "../components/ui/AppTooltip";

// A tab's tooltip opens under the tab, over the view the press shows.

describe("a tooltip that closes on press", () => {
    it("closes when pressed, stays shut while the pointer rests, and opens on the next visit", async () => {
        const press = vi.fn();
        render(
            <AppTooltip title="What the view shows" closeOnPress>
                <button type="button" onPointerDown={press}>
                    Runway
                </button>
            </AppTooltip>
        );
        const tab = screen.getByRole("button");
        fireEvent.pointerEnter(tab);
        fireEvent.mouseOver(tab);
        await screen.findByRole("tooltip");
        fireEvent.pointerDown(tab);
        expect(press).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
        fireEvent.mouseOver(tab);
        await new Promise((r) => setTimeout(r, 250));
        expect(screen.queryByRole("tooltip")).toBeNull();
        fireEvent.pointerLeave(tab);
        fireEvent.mouseLeave(tab);
        fireEvent.mouseOver(tab);
        await screen.findByRole("tooltip");
    });
});
