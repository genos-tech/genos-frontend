/**
 * The icon buttons under an answer are 44px targets on a touch screen (MIP-3886, MIP-3932). They
 * keep their size and look: the hit area is invisible, and nothing changes with a mouse.
 */
import { readFileSync } from "node:fs";
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { cssWithMediaOf } from "./utils/cssOf";

import { AgentTurn, type AgentTurnProps } from "../features/agentQA/AgentTurn";
import { buildAgentTurnLabels } from "../features/agentQA/agentTurnLabels";
import { getMessages } from "../i18n";

const labels = buildAgentTurnLabels(getMessages("en"), "spotlight");

const mount = (over: Partial<AgentTurnProps> = {}) => {
    render(
        <CssVarsProvider>
            <AgentTurn
                answer=""
                answerSources={[]}
                askedQuery="What is due?"
                askError="boom"
                isCurrent={false}
                labels={labels}
                toolEvents={[]}
                onPreview={vi.fn()}
                onRetry={vi.fn()}
                {...over}
            />
        </CssVarsProvider>
    );
    const button = screen.getByRole("button", { name: labels.actions.retry });
    return cssWithMediaOf(button.closest(".turn-actions")!);
};

const coarse = (css: string) => css.split("\n").filter((l) => l.includes("(pointer: coarse)"));

const expectTouchRow = (css: string) => {
    const rules = coarse(css);
    const area = rules.find((l) => l.includes("button::after"))!;
    expect(area).toContain("position: absolute");
    expect(area).toContain("width: 44px");
    expect(area).toContain("height: 44px");
    // 6px past the end at most: the list around the bubble clips what reaches further.
    expect(area).toContain("right: -6px");
    // Neighbours sit 44px apart, centre to centre.
    expect(rules.some((l) => l.includes("column-gap: 24px"))).toBe(true);
    // The areas reach 6px above the row, which sits 2px under the answer: 4px more keeps a
    // control at the end of the answer whole.
    expect(rules.some((l) => l.includes("margin-top: 4px"))).toBe(true);
    expect(
        css
            .split("\n")
            .filter((l) => !l.includes("@media"))
            .join("\n")
    ).not.toMatch(/::after|24px/);
};

describe("The buttons under an answer (MIP-3886, MIP-3932)", () => {
    it("gives a failed answer's row 44px hit areas on a touch screen only", () => {
        expectTouchRow(mount());
    });

    it("gives a finished answer's row the same", () => {
        expectTouchRow(mount({ answer: "Two tasks.", askError: null }));
    });

    it("is used by every row of answer buttons", () => {
        // The live turn and the read-only turn of Spotlight's History draw their own rows.
        for (const file of [
            "src/features/agentQA/AgentTurn.tsx",
            "src/features/spotlight/SpotlightContent.tsx",
        ]) {
            const rows = readFileSync(file, "utf8").split('className="turn-actions"').slice(1);
            expect(rows.length).toBeGreaterThan(0);
            for (const row of rows) {
                expect(row.slice(0, row.indexOf(">"))).toContain("answerActionsTouchSx");
            }
        }
    });
});
