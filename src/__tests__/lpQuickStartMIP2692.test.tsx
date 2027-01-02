/**
 * /docs/quick-start (MIP-2692): the copy's own rules, where a test can check them. Every picture is
 * in `public/`, every link goes somewhere, both languages describe the same steps, and the sentence
 * to paste is the one the app shows.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { connectAi } from "../i18n/locales/en/connectAi";
import { ja as jaApp } from "../i18n/locales/ja";
import {
    GENERAL_SKILLS,
    QUICK_START_COPY,
    QUICK_START_PREFERENCE,
    type QuickStartStep,
} from "../lp/copy/quickStart";
import { GUIDE_SHOTS } from "../lp/guides/guideShots";
import { RULES_TEXT } from "../lp/quickstart/rulesText";
import shotSizes from "../lp/quickstart/shotSizes.json";
import QuickStartPage from "../lp/QuickStartPage";
import { routeFor } from "../lp/seo/routes";
import { fetchPublicBillingPlans, type BillingPlans } from "../services/billingApi";

vi.mock("../services/billingApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/billingApi")>()),
    fetchPublicBillingPlans: vi.fn().mockResolvedValue(null),
}));

const LANGS = ["en", "ja"] as const;
const PUBLIC = resolve(__dirname, "../../public");
const sizes = shotSizes as unknown as Record<string, number[]>;

const everyString = (v: unknown): string[] =>
    typeof v === "string"
        ? [v]
        : Array.isArray(v)
          ? v.flatMap(everyString)
          : v && typeof v === "object"
            ? Object.values(v).flatMap(everyString)
            : [];

const stepsOf = (lang: (typeof LANGS)[number]): QuickStartStep[] => {
    const c = QUICK_START_COPY[lang];
    return [
        ...Object.values(c.connect.tabs).flatMap((t) => t.steps),
        ...c.setup.steps,
        ...c.work.steps,
    ];
};

describe("quick start copy", () => {
    it.each(LANGS)("%s: every picture exists and has its size", (lang) => {
        const c = QUICK_START_COPY[lang];
        const shots = stepsOf(lang).flatMap((s) => s.show ?? []);
        const genos = [
            ...shots.flatMap((s) => (s.kind === "shot" ? [s.name] : [])),
            ...c.trouble.items.flatMap((i) => (i.shot ? [i.shot.name] : [])),
        ];
        expect(genos.length).toBeGreaterThan(4);
        for (const name of genos) {
            expect(sizes[name], name).toHaveLength(2);
            const narrow = sizes[`${name}-narrow`] ? ["-narrow", "-narrow-dark"] : [];
            for (const suffix of ["", "-dark", ...narrow]) {
                const file = `${PUBLIC}/lp/quickstart/${lang}/${name}${suffix}.webp`;
                expect(existsSync(file), file).toBe(true);
            }
        }
        const terms = shots.flatMap((s) => (s.kind === "term" ? [s.name] : []));
        expect(terms.length).toBeGreaterThan(5);
        for (const name of terms) {
            for (const full of [name, `${name}-narrow`]) {
                expect(sizes[`term/${full}`], full).toHaveLength(2);
                const file = `${PUBLIC}/lp/quickstart/term/${full}.webp`;
                expect(existsSync(file), file).toBe(true);
            }
        }
        expect(GUIDE_SHOTS.connect[lang]).toBeDefined();
    });

    it("Japanese shows the same steps and pictures as English, in the same order", () => {
        const shape = (lang: (typeof LANGS)[number]) =>
            stepsOf(lang).map((s) =>
                (s.show ?? []).map((x) => ("name" in x ? `${x.kind}:${x.name}` : x.kind))
            );
        expect(shape("ja")).toEqual(shape("en"));
        const packs = (lang: (typeof LANGS)[number]) =>
            QUICK_START_COPY[lang].skills.packs.map((p) => [p.pack, p.example]);
        expect(packs("ja")).toEqual(packs("en"));
        expect(QUICK_START_COPY.ja.trouble.items).toHaveLength(
            QUICK_START_COPY.en.trouble.items.length
        );
    });

    it.each(LANGS)("%s lists the skills setup suggests, each pack with one of its own", (lang) => {
        const { general, packs } = QUICK_START_COPY[lang].skills;
        expect(general.map(([name]) => name)).toEqual([...GENERAL_SKILLS]);
        for (const p of packs) expect(p.example.startsWith(`/${p.pack}:`), p.example).toBe(true);
    });

    it.each(LANGS)("%s links only to real sections and routes", (lang) => {
        const c = QUICK_START_COPY[lang];
        const text = everyString(c).join("\n");
        for (const m of text.matchAll(/\]\(#([a-z-]+)\)/g)) {
            expect(["connect", "setup", "work", "skills", "trouble"]).toContain(m[1]);
        }
        const routes = [...text.matchAll(/\]\((\/[a-z-/]+)\)/g)].map((m) => m[1]);
        for (const to of [...routes, ...c.next.links.map((l) => l.to)]) {
            expect(routeFor(to), to).toBeDefined();
        }
    });

    it.each(LANGS)("%s: gives VS Code its own way to the plugin (MIP-4297)", (lang) => {
        // The two typed commands work in a terminal only; VS Code adds the same repository in a
        // window that `/plugins` opens.
        const install = QUICK_START_COPY[lang].connect.tabs.claudeCode.steps[0];
        expect(install.show).toContainEqual({
            kind: "command",
            label: expect.stringMatching(/VS Code.*\/plugins.*genos（?\s?\(?from genos/),
            text: "genos-tech/genos-claude-plugin",
        });
    });

    it("pastes the same sentence as Settings, Connect your AI", () => {
        expect(QUICK_START_PREFERENCE.en).toBe(connectAi.prefText);
        expect(QUICK_START_PREFERENCE.ja).toBe(jaApp.settings?.connectedApps?.connectAi?.prefText);
    });

    it("names no plugin version and no personal data", () => {
        const text = [...LANGS.flatMap((l) => everyString(QUICK_START_COPY[l])), RULES_TEXT].join(
            "\n"
        );
        expect(text).not.toMatch(/\d+\.\d+\.\d+/);
        expect(text).not.toMatch(/[\w.]+@[\w-]+\.[a-z]{2,}/i);
        expect(RULES_TEXT).toMatch(/^<!-- genos-rules:begin /);
        expect(RULES_TEXT).toContain("<!-- genos-rules:end -->");
        expect(RULES_TEXT).not.toMatch(/genos-rules:begin v\d/);
        expect(RULES_TEXT).not.toMatch(/<role>|<language>|<project name>/);
    });

    it.each(LANGS)("%s says ChatGPT is not tested end to end", (lang) => {
        expect(QUICK_START_COPY[lang].connect.tabs.chatgpt.after).toMatch(
            /not been tested|動作確認できていません/
        );
    });

    // MIP-2978: a key connection shows only the MCP server's own prompts (genos-api
    // origin/views/public/mcp/prompts.py); the page names them exactly and links the key manual.
    it.each(LANGS)("%s explains the API-key path and its three server commands", (lang) => {
        const answers = QUICK_START_COPY[lang].trouble.items.map((i) => i.a).join("\n");
        for (const name of ["catch_me_up", "plan_my_day", "make_html_note"]) {
            expect(answers).toContain(`\`${name}\``);
        }
        expect(answers).toContain("Authorization: ApiKey");
        expect(answers).toContain("claude mcp remove genos");
        expect(answers).toContain("](/docs/api-keys)");
    });
});

describe("QuickStartPage", () => {
    it("shows the Claude Code steps first and the other apps on their tabs", () => {
        render(
            <MemoryRouter initialEntries={["/docs/quick-start"]}>
                <QuickStartPage />
            </MemoryRouter>
        );
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
            QUICK_START_COPY.en.title
        );
        const code = QUICK_START_COPY.en.connect.tabs.claudeCode.steps[0].title;
        const claude = QUICK_START_COPY.en.connect.tabs.claude.steps[1].title;
        expect(screen.getByRole("heading", { name: code })).toBeTruthy();
        expect(screen.queryByRole("heading", { name: claude })).toBeNull();
        fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
        expect(screen.getByRole("heading", { name: claude })).toBeTruthy();
        expect(screen.queryByRole("heading", { name: code })).toBeNull();
    });
});

// MIP-4208: the page says Core is needed; that the first month is free, only the server can say.
describe("/docs/quick-start and the free month", () => {
    const show = (first_month_offer: boolean) => {
        vi.mocked(fetchPublicBillingPlans).mockResolvedValue({
            billing_enabled: true,
            first_month_offer,
            tiers: [{ tier: "core", price: { amount: 1000, currency: "usd", interval: "month" } }],
        } as unknown as BillingPlans);
        vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
        localStorage.clear();
        return render(
            <MemoryRouter initialEntries={["/docs/quick-start"]}>
                <QuickStartPage />
            </MemoryRouter>
        );
    };
    const head = (container: HTMLElement) =>
        container.querySelector(".lp-pagehead")!.textContent ?? "";
    const LINE = "Claude connection free for 30 days, no card. After that, Core is $10 a month.";

    it("names it under the plan line while the offer is on", async () => {
        const { container } = show(true);
        await vi.waitFor(() => expect(head(container)).toContain(LINE));
        expect(head(container)).toContain("Core plan or above");
    });

    it("promises nothing while it is off", async () => {
        const { container } = show(false);
        await vi.waitFor(() => expect(fetchPublicBillingPlans).toHaveBeenCalled());
        await Promise.resolve();
        expect(head(container)).not.toMatch(/free|30 days|\$/i);
        vi.restoreAllMocks();
    });
});
