/**
 * MIP-4209: a connected AI app's four answers (what it keeps, who sees it, whether two clients can
 * mix, how to undo).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AiAppFacts } from "../components/ui/AiAppFacts";
import { aiFacts } from "../i18n/locales/en/aiFacts";

describe("AiAppFacts", () => {
    it("keeps the answers closed until asked, then shows all four", () => {
        render(<AiAppFacts />);
        const button = screen.getByRole("button", { name: aiFacts.title });
        expect(button.getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByText(aiFacts.keepsA)).not.toBeVisible();

        fireEvent.click(button);

        expect(button.getAttribute("aria-expanded")).toBe("true");
        for (const answer of [aiFacts.keepsA, aiFacts.seesA, aiFacts.mixA, aiFacts.undoA]) {
            expect(screen.getByText(answer)).toBeVisible();
        }
    });
});
