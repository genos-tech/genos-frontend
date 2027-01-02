/** The question card with a recommendation that says why (MIP-4314). */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionAnswerControls } from "../features/inbox/components/QuestionAnswerControls";
import { mapTaskQuestion } from "../features/tasks/services/taskQuestions";
import { I18nProvider } from "../i18n";

const card = (recommendation: string, recommendedOption: string | null) =>
    render(
        <CssVarsProvider>
            <I18nProvider>
                <QuestionAnswerControls
                    question={{
                        options: ["March", "April"],
                        recommendation,
                        recommendedOption,
                    }}
                    onAnswer={vi.fn()}
                />
            </I18nProvider>
        </CssVarsProvider>
    );

describe("the recommended option's button", () => {
    it("is marked, and the reason stays on the card", () => {
        card("April: it leaves three months", "April");
        expect(screen.getByRole("button", { name: "April (recommended)" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "March" })).toBeInTheDocument();
        expect(screen.getByText("April: it leaves three months")).toBeInTheDocument();
    });

    it("says no more than the button when the recommendation is the option", () => {
        card("april", "April");
        expect(screen.getByRole("button", { name: "April (recommended)" })).toBeInTheDocument();
        expect(screen.queryByText("april")).toBeNull();
    });

    it("is none when the server is not sure which is meant", () => {
        card("March or April: either works", null);
        expect(screen.queryByRole("button", { name: /recommended/ })).toBeNull();
        expect(screen.getByText("March or April: either works")).toBeInTheDocument();
    });

    it("is read on a task comment's question too", () => {
        const q = mapTaskQuestion({
            comment_id: 1,
            question: "When?",
            state: "open",
            options: ["March", "April"],
            recommendation: "April: it leaves three months",
            recommended_option: "April",
        });
        expect(q?.recommendedOption).toBe("April");
    });
});
