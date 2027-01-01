/**
 * MIP-4196: the quiet answered line says "Saved", and "Picked up by Claude 10:42" only once the
 * server says an AI app of the asker was given the answer.
 *
 * Pinned: nothing about a pick-up until there is one; the app's name, or "your AI app" when the
 * server can not tell which; the day again only when it is another one; a question closed with its
 * task says nothing of it; both wire reads carry it; all seven locales have the words.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
    AnswerStatusLine,
    type AnswerStatusFacts,
} from "../features/inbox/components/AnswerStatus";
import { mapAnswered } from "../features/inbox/services/agentQuestions";
import { mapTaskQuestion } from "../features/tasks/services/taskQuestions";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

// Local times, so the words below hold in any time zone.
const answeredAt = new Date(2026, 11, 19, 10, 15).toISOString();
const sameDay = new Date(2026, 11, 19, 10, 42).toISOString();
const nextDay = new Date(2026, 11, 20, 9, 5).toISOString();

const line = (facts: Partial<AnswerStatusFacts>) => {
    const view = render(
        <CssVarsProvider>
            <AnswerStatusLine
                facts={{ closedWithTask: false, answer: "Yes", at: answeredAt, ...facts }}
            />
        </CssVarsProvider>
    );
    const text = screen.getByTestId("agent-question-status-line").textContent ?? "";
    return { text: text.replace(/\s/g, " "), view };
};

describe("the answered line", () => {
    it("says saved, and nothing of a pick-up until there is one", () => {
        const { text } = line({});
        expect(text).toBe("Saved: Yes · Dec 19, 10:15 AM");
        expect(text).not.toMatch(/Picked up|received|working/i);
    });

    it("says which app picked it up and when, with the time alone on the same day", () => {
        const { text, view } = line({ pickedUp: { app: "claude", at: sameDay } });
        expect(text).toBe("Saved: Yes · Dec 19, 10:15 AM · Picked up by Claude 10:42 AM");
        const times = view.container.querySelectorAll("time");
        expect(times).toHaveLength(2);
        expect(times[1].getAttribute("datetime")).toBe(sameDay);
    });

    it("gives the day too when it is another one", () => {
        const { text } = line({ pickedUp: { app: "chatgpt", at: nextDay } });
        expect(text).toContain("Picked up by ChatGPT Dec 20, 9:05 AM");
    });

    it("names no app it can not tell", () => {
        const { text } = line({ pickedUp: { app: "other", at: sameDay } });
        expect(text).toContain("Picked up by your AI app 10:42 AM");
    });

    it("says nothing of it for a question closed with its task", () => {
        const { text } = line({ closedWithTask: true, pickedUp: { app: "claude", at: sameDay } });
        expect(text).not.toContain("Picked up");
    });
});

describe("the wire", () => {
    const answer = (picked_up: unknown) => ({
        choice: "Yes",
        at: answeredAt,
        picked_up: picked_up as { app: string; at: string } | null,
    });
    const row = { comment_id: 1, task_id: 2, question: "Ship?", state: "answered" };

    it("carries the pick-up into the comment's question and the Inbox's line", () => {
        const picked = { app: "claude", at: sameDay };
        expect(mapTaskQuestion({ ...row, answer: answer(picked) })!.answer!.pickedUp).toEqual(
            picked
        );
        expect(mapAnswered({ ...row, answer: answer(picked) })!.answer.pickedUp).toEqual(picked);
    });

    it("reads a server that says nothing of it as not picked up", () => {
        expect(
            mapTaskQuestion({ ...row, answer: answer(undefined) })!.answer!.pickedUp
        ).toBeNull();
        expect(mapAnswered({ ...row, answer: answer(null) })!.answer.pickedUp).toBeNull();
    });
});

it("has the words in all seven locales", () => {
    for (const locale of [en, ja, zh, es, fr, hi, ar]) {
        const words = locale.inbox!.agentQuestion!;
        expect(words.answered).toContain("{answer}");
        expect(words.pickedUpBy).toContain("{app}");
        expect(words.pickedUpBy).toContain("{time}");
        expect(words.pickedUpByApp).toContain("{time}");
    }
});
