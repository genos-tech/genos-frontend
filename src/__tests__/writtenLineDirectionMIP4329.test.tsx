// MIP-4329: in the Arabic view an English title or message showed its full stop at the wrong
// end. Text a person wrote takes its direction from its own words. jsdom does no bidi layout,
// so this pins the hooks and the rules; the layout was checked in a browser.
import { readFileSync } from "node:fs";
import path from "node:path";
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { hashMentionTextSx } from "../components/editors/hashMentionHelpers";
import { TASK_PALETTE } from "../components/editors/mentionPalettes";
import { NavItem } from "../components/ui/nav/NavItem";
import { TaskTitle } from "../features/tasks/components/card/parts";

const css = readFileSync(path.resolve(__dirname, "../App.css"), "utf8");
/** The declarations of the rule whose selector list starts with `selector`. */
const rule = (selector: string) => {
    const from = css.indexOf(`\n${selector}`);
    expect(from).toBeGreaterThan(-1);
    return css.slice(css.indexOf("{", from), css.indexOf("}", from));
};

describe("the direction of written words (MIP-4329)", () => {
    it("a task title and a sidebar row's label carry the line rule", () => {
        render(
            <CssVarsProvider>
                <TaskTitle>Plan the launch.</TaskTitle>
                <NavItem label="Client site rebuild." />
            </CssVarsProvider>
        );
        expect(screen.getByText("Plan the launch.").className).toContain("g-written-line");
        expect(screen.getByText("Client site rebuild.").className).toContain("g-written-line");
    });

    it("a task chip in a line does not decide the line's direction", () => {
        expect(hashMentionTextSx(TASK_PALETTE).unicodeBidi).toBe("isolate");
    });

    it("lines and rich text take their own direction and stay on the view's side", () => {
        for (const selector of [".g-written-line", ".bn-inline-content:not(code),"]) {
            expect(rule(selector)).toContain("unicode-bidi: plaintext;");
            expect(rule(selector)).toContain("text-align: match-parent;");
        }
    });
});
