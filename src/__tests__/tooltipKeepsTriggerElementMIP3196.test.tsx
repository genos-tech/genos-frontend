/**
 * MIP-3196: Joy's Tooltip clones its child with `component: undefined`. A component
 * that spreads its props over its own `component` then renders a `div`.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AppTooltip } from "../components/ui/AppTooltip";
import { Clickable } from "../components/ui/Clickable";
import { PlainButton } from "../components/ui/PlainButton";

describe("a tooltip trigger keeps its element", () => {
    it.each(["span", "li", "div"] as const)("Clickable as=%s", (as) => {
        render(
            <AppTooltip title="Tip">
                <Clickable as={as} onActivate={() => {}}>
                    Text
                </Clickable>
            </AppTooltip>
        );
        expect(screen.getByRole("button").tagName).toBe(as.toUpperCase());
    });

    it("PlainButton stays a button, in the tab order", () => {
        render(
            <AppTooltip title="Tip">
                <PlainButton>Text</PlainButton>
            </AppTooltip>
        );
        const button = screen.getByRole("button");
        expect(button.tagName).toBe("BUTTON");
        button.focus();
        expect(document.activeElement).toBe(button);
    });
});
