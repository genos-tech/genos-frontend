/**
 * MIP-3930: a daily AI limit that refuses a request, and the notice that closes a cut-off or stopped
 * answer in a report line or a shared answer's preview, read in the person's language.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { readableAnswerPreview, readableReportLine } from "../features/agentQA/readableAiError";
import { GenosReportBody } from "../features/inbox/components/GenosReportBody";
import { SpotlightResultItem } from "../features/spotlight/SpotlightResultItem";
import * as webPart from "../features/webPart/webPart";
import { fmt, getMessages, loadLocale, type Locale } from "../i18n";
import { I18nContext } from "../i18n/i18nContext";
import { askAgentStream, fetchNoteSummary, fetchThreadSummary } from "../services/agentApi";

const LOCALES: Locale[] = ["en", "ja", "zh", "es", "fr", "hi", "ar"];
const OTHERS = LOCALES.filter((locale) => locale !== "en");

beforeAll(async () => {
    await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

const agent = (locale: Locale) => getMessages(locale).services.agent;
const states = (locale: Locale) => getMessages(locale).spotlight.states;

// genos-api's 429 bodies (search_engine/agent_views.py, services/demo_ai_limits.py).
const REFUSALS = [
    {
        name: "the daily ask limit",
        body: {
            error: "You've used all 20 AI asks for today. Upgrade your plan to keep going.",
            category: "llm_ask",
            used: 20,
            limit: 20,
        },
        expected: (locale: Locale) => fmt(agent(locale).dailyAskLimit, { limit: 20 }),
    },
    {
        name: "a model's daily limit",
        body: {
            error:
                "You've used all 5 Claude Opus 5 asks for today. " +
                "Switch to another model or upgrade your plan to keep going.",
            category: "model",
            model: "claude-opus-5",
            used: 5,
            limit: 5,
        },
        expected: (locale: Locale) =>
            fmt(agent(locale).dailyModelLimit, { limit: 5, model: "Claude Opus 5" }),
    },
    ...(
        [
            ["low", "Low", "effortLow"],
            ["medium", "Medium", "effortMedium"],
            ["high", "High", "effortHigh"],
        ] as const
    ).map(([effort, word, key]) => ({
        name: `the ${effort} effort's daily limit`,
        body: {
            error:
                `You've used all 3 ${word}-effort asks for today. ` +
                "Switch to a lower effort or upgrade your plan to keep going.",
            category: "model",
            model: "some-model",
            effort,
            used: 3,
            limit: 3,
        },
        expected: (locale: Locale) =>
            fmt(agent(locale).dailyEffortLimit, { limit: 3, effort: agent(locale)[key] }),
    })),
    {
        name: "the demo's daily limit",
        body: {
            error: "The demo's AI is at its limit for today. Create a free account to keep using Genos AI.",
            category: "demo_limit",
            reason: "ip",
        },
        expected: (locale: Locale) => agent(locale).demoDailyLimit,
    },
    {
        name: "an unusual number of requests in a day",
        body: {
            error:
                "You've made an unusual number of AI requests today. " +
                "Please try again tomorrow, or contact support if you need a higher limit.",
            category: "rate_limit",
        },
        expected: (locale: Locale) => agent(locale).unusualDailyUse,
    },
];

const refuseWith = (body: object) =>
    vi.stubGlobal(
        "fetch",
        vi.fn(
            async () =>
                new Response(JSON.stringify({ ...body, limit_reached: true }), { status: 429 })
        )
    );

const askError = async () => {
    const onError = vi.fn();
    await askAgentStream({
        query: "q",
        teamId: "t",
        accessToken: "tok",
        onError,
    } as never);
    return onError.mock.calls[0][0] as string;
};

const SUMMARIES = [
    () =>
        fetchThreadSummary({
            accessToken: "tok",
            teamId: "t",
            threadContext: { chatType: 2, chatId: "c", threadId: "m" },
        } as never),
    () =>
        fetchNoteSummary({
            accessToken: "tok",
            teamId: "t",
            noteContext: { noteType: "personal", noteId: 1 },
        } as never),
];

describe.each(REFUSALS)("$name", ({ body, expected }) => {
    afterEach(() => {
        vi.unstubAllGlobals();
        window.localStorage.clear();
    });

    it.each(LOCALES)("refuses an ask and both summaries in %s", async (locale) => {
        window.localStorage.setItem("genos-locale", locale);
        const sentence = expected(locale);
        expect(sentence).not.toContain("{");
        if (locale === "en") expect(sentence).toBe(body.error);
        else expect(sentence).not.toBe(expected("en"));

        refuseWith(body);
        expect(await askError()).toBe(sentence);
        for (const summary of SUMMARIES) {
            refuseWith(body);
            await expect(summary()).rejects.toThrow(sentence);
        }
    });
});

describe("in the store app, where nothing is sold", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        window.localStorage.clear();
    });

    it.each(LOCALES)(
        "a plan's daily limit says only that it was reached, in %s",
        async (locale) => {
            window.localStorage.setItem("genos-locale", locale);
            vi.spyOn(webPart, "canBuyHere").mockReturnValue(false);
            for (const { body } of REFUSALS.filter((r) => r.body.error.includes("upgrade"))) {
                refuseWith(body);
                expect(await askError()).toBe(getMessages(locale).app.snackbar.limitReachedInApp);
            }
        }
    );
});

const CUT_OFF =
    "*(This reply was cut off because it reached the length limit. Ask me to continue, " +
    "or, if you asked me to write something, ask for it in smaller parts.)*";
const STOPPED =
    "*(This reply was stopped early by the AI model's safety check, so it may be incomplete. " +
    "Try rephrasing, or ask me to continue.)*";

const NOTICES = [
    ["cut off", CUT_OFF, (locale: Locale) => states(locale).cutOffNotice],
    [
        "stopped",
        STOPPED,
        (locale: Locale) =>
            fmt(states(locale).stoppedNotice, { check: states(locale).checkSafety }),
    ],
] as const;

// A report line is the answer's line without its emphasis marks.
const asReportLine = (notice: string) => notice.replace(/\*/g, "");

const inLocale = (locale: Locale, node: React.ReactNode) =>
    render(
        <I18nContext.Provider value={{ t: getMessages(locale), locale, setLocale: () => {} }}>
            <CssVarsProvider>
                <MemoryRouter>{node}</MemoryRouter>
            </CssVarsProvider>
        </I18nContext.Provider>
    );

describe.each(NOTICES)("the %s notice", (_name, raw, sentence) => {
    it.each(LOCALES)("is a report line in %s", (locale) => {
        const line = `(${sentence(locale)})`;
        expect(readableReportLine(asReportLine(raw), states(locale))).toBe(line);
        if (locale !== "en") expect(sentence(locale)).not.toBe(sentence("en"));
    });

    it.each(LOCALES)("closes a shared answer's preview in %s", (locale) => {
        expect(readableAnswerPreview(`Half an answer ${raw}`, states(locale))).toBe(
            `Half an answer (${sentence(locale)})`
        );
    });

    it.each([1, 2] as const)("is read that way in a version %s report card", (version) => {
        const line = asReportLine(raw);
        inLocale(
            "ja",
            <GenosReportBody
                itemBody={{
                    ...(version === 2 ? { version } : {}),
                    title: "A skill",
                    text: "Half an answer",
                    sections: [{ heading: "", items: [{ text: line }] }],
                }}
            />
        );
        expect(screen.getByText(`(${sentence("ja")})`)).toBeTruthy();
        expect(screen.queryByText(line)).toBeNull();
    });

    it("is read that way in a search result for a shared answer", () => {
        const { container } = inLocale(
            "ja",
            <SpotlightResultItem
                query="answer"
                result={
                    {
                        entity_id: "spotlight_answer:r1",
                        entity_type: "spotlight_answer",
                        title: "A question",
                        snippet: `Half an answer ${raw}`,
                        matched_chunk_types: [],
                        matched_terms: [],
                        related_entity_ids: [],
                        updated_at: null,
                    } as never
                }
                onSelect={() => {}}
            />
        );
        expect(container.textContent).toContain(sentence("ja"));
        expect(container.textContent).not.toContain("This reply was");
    });
});

describe("a preview cut inside the notice", () => {
    it.each(OTHERS)("ends before it in %s", (locale) => {
        for (const cut of [
            "Half an answer *(This reply was cut off because it reached...",
            "Half an answer *(This reply was stopped early by the AI model's...",
        ]) {
            expect(readableAnswerPreview(cut, states(locale))).toBe("Half an answer...");
        }
    });
});

describe("any other text", () => {
    it("is left as it is", () => {
        for (const own of [
            "",
            "An answer.",
            "A list of (things)...",
            "(This reply was cut off.)",
            "An answer *(This reply was mine)*",
            "Quoting *(This reply was mine...",
        ]) {
            expect(readableReportLine(own, states("ja"))).toBe(own);
            expect(readableAnswerPreview(own, states("ja"))).toBe(own);
        }
    });
});
