// MIP-4322: in the Arabic view an English question or recommendation showed its question mark
// or full stop at the wrong end. Words a person wrote take their own direction.
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentQuestionCard } from "../features/inbox/components/AgentQuestionCard";
import { AnsweredQuestionLine } from "../features/inbox/components/AnsweredQuestionLine";
import { InboxLinkChip } from "../features/inbox/components/InboxLinkChip";
import { I18nProvider } from "../i18n";
import { isolateText } from "../utils/bidi";

const show = (node: React.ReactNode) =>
    render(
        <CssVarsProvider>
            <I18nProvider>{node}</I18nProvider>
        </CssVarsProvider>
    );

const question = {
    taskId: 1,
    projectId: 5,
    commentId: 2,
    displayId: "ACME-1",
    taskTitle: "Launch.",
    path: "",
    question: "Which month do we launch?",
    options: ["Yes, in May.", "No."],
    recommendation: "May, before the fair.",
    dueDate: null,
    askedBy: null,
    askedAt: "",
};

describe("the direction of written words (MIP-4322)", () => {
    it("the question, its options and the recommendation take their own", () => {
        show(<AgentQuestionCard question={question} onAnswer={vi.fn()} />);
        expect(screen.getByText(question.question).getAttribute("dir")).toBe("auto");
        for (const text of [...question.options, question.recommendation])
            expect(screen.getByText(text).tagName).toBe("BDI");
    });

    it("so does an answered question", () => {
        const answered = { ...question, answer: { text: "May.", at: "", where: "" } };
        show(<AnsweredQuestionLine question={answered as never} />);
        expect(screen.getByText(question.question).getAttribute("dir")).toBe("auto");
    });

    it("words put inside a sentence are fenced only when they run the other way", () => {
        const fenced = (text: string) => `\u2068${text}\u2069`;
        expect(isolateText("Yes.", "ar")).toBe(fenced("Yes."));
        expect(isolateText("نعم.", "en")).toBe(fenced("نعم."));
        expect(isolateText("Yes.", "en")).toBe("Yes.");
        expect(isolateText("«نعم».", "ar")).toBe("«نعم».");
        expect(isolateText("2027, yes.", "ar")).toBe(fenced("2027, yes."));
        // An Arabic digit or question mark is not a letter: the first letter decides.
        expect(isolateText("\u0665 items.", "ar")).toBe(fenced("\u0665 items."));
        expect(isolateText("\u061F yes", "ar")).toBe(fenced("\u061F yes"));
    });

    it("a task chip takes its direction from the title, not from the task id", () => {
        const direction = (label: string) => {
            show(<InboxLinkChip label={label} onClick={vi.fn()} />);
            return screen.getByText(label).getAttribute("dir");
        };
        expect(direction("ACME-1 Launch.")).toBe("ltr");
        expect(direction("ACME-2 أطلق الموقع.")).toBe("rtl");
        expect(direction("مشروع الموقع")).toBe("rtl");
    });
});
