/**
 * "Ask again" under a failed answer is a 44px target on a touch screen (MIP-3886). The button
 * keeps its size and look: the hit area is invisible, and nothing changes with a mouse.
 */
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

describe("Ask again under a failed answer (MIP-3886)", () => {
    it("has a 44px hit area on a touch screen only", () => {
        const css = mount();
        const rules = coarse(css);
        const area = rules.find((l) => l.includes("button::after"))!;
        expect(area).toContain("position: absolute");
        expect(area).toContain("width: 44px");
        expect(area).toContain("height: 44px");
        // 6px past the end at most: the list around the bubble clips what reaches further.
        expect(area).toContain("right: -6px");
        // Neighbours (Copy, when part of an answer arrived) sit 44px apart, centre to centre.
        expect(rules.some((l) => l.includes("column-gap: 24px"))).toBe(true);
        expect(
            css
                .split("\n")
                .filter((l) => !l.includes("@media"))
                .join("\n")
        ).not.toMatch(/::after|24px/);
    });

    it("leaves the row of a finished answer as it is", () => {
        expect(coarse(mount({ answer: "Two tasks.", askError: null }))).toEqual([]);
    });
});
