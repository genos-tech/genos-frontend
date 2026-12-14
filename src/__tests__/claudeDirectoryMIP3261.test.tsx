/**
 * MIP-3261: Genos is in Claude's connector directory (a Community connector). Every place that tells
 * a person how to connect claude.ai says "add it from the directory" first, links the listing, and
 * keeps the custom connector address as the short fallback. Nobody is told Genos may not be listed
 * yet, and no text claims more than the label "Community".
 */
import { readFileSync } from "node:fs";
import { render, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { connectApp } from "../i18n/locales/en/connectApp";
import { enFull as en } from "../i18n/locales/en/full";
import { INTEGRATIONS_COPY } from "../lp/copy/integrations";
import { QUICK_START_COPY } from "../lp/copy/quickStart";
import DevelopersPage from "../lp/DevelopersPage";
import { GUIDES } from "../lp/guides/guides";
import IntegrationsPage from "../lp/IntegrationsPage";
import { CLAUDE_DIRECTORY_URL } from "../utils/mcpConnect";

const everyString = (v: unknown): string[] =>
    typeof v === "string"
        ? [v]
        : Array.isArray(v)
          ? v.flatMap(everyString)
          : v && typeof v === "object"
            ? Object.values(v).flatMap(everyString)
            : [];

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

const TEXTS: Record<string, string> = {
    "app panel (en)": everyString(en.settings.connectedApps.connectAi).join("\n"),
    "public /developers (en)": everyString(connectApp).join("\n"),
    "quick start (en)": everyString(QUICK_START_COPY.en.connect.tabs.claude).join("\n"),
    "quick start (ja)": everyString(QUICK_START_COPY.ja.connect.tabs.claude).join("\n"),
    "integrations (en)": everyString(
        INTEGRATIONS_COPY.en.items.find((i) => i.id === "claude")
    ).join("\n"),
    "integrations (ja)": everyString(
        INTEGRATIONS_COPY.ja.items.find((i) => i.id === "claude")
    ).join("\n"),
    "manual (en)": read("../manual/en/connecting.md"),
    "manual (ja)": read("../manual/ja/connecting.md"),
};

describe("Genos in Claude's connector directory (MIP-3261)", () => {
    it("the listing address is the one Ken published", () => {
        expect(CLAUDE_DIRECTORY_URL).toBe("https://claude.ai/directory/connectors/genos");
    });

    it.each(Object.keys(TEXTS))("%s: no 'not listed yet', no claim beyond Community", (name) => {
        const text = TEXTS[name];
        expect(text).not.toMatch(/not listed yet|まだ掲載されていない|まだ載っていない/i);
        expect(text).not.toMatch(/verified|official|approved by Anthropic|公式|認定/i);
    });

    it.each(Object.keys(TEXTS))(
        "%s: names Connect to Claude, Community, and the fallback",
        (name) => {
            const text = TEXTS[name];
            expect(text).toContain("Connect to Claude");
            expect(text).toContain("Community");
            expect(text).toContain("Add custom connector");
        }
    );

    it.each([
        "quick start (en)",
        "quick start (ja)",
        "integrations (en)",
        "integrations (ja)",
        "manual (en)",
        "manual (ja)",
    ])("%s: links the listing", (name) => {
        expect(TEXTS[name]).toContain(CLAUDE_DIRECTORY_URL);
    });

    it("the public /developers page links the listing in a new tab", () => {
        const { container } = render(
            <MemoryRouter>
                <DevelopersPage />
            </MemoryRouter>
        );
        const link = within(container).getByRole("link", { name: connectApp.claudeDirectoryLink });
        expect(link.getAttribute("href")).toBe(CLAUDE_DIRECTORY_URL);
        expect(link.getAttribute("target")).toBe("_blank");
        expect(link.getAttribute("rel")).toContain("noopener");
        expect(within(container).getByText(connectApp.claudeFallback)).toBeTruthy();
    });

    it("/integrations links the listing as a plain link, not a router link", () => {
        const { container } = render(
            <MemoryRouter>
                <IntegrationsPage />
            </MemoryRouter>
        );
        const link = container.querySelector(`a[href="${CLAUDE_DIRECTORY_URL}"]`);
        expect(link).not.toBeNull();
        expect(link?.getAttribute("target")).toBe("_blank");
    });

    it.each(["en", "ja"] as const)(
        "%s: the by-address film sits in the by-address step, after the address box (not above the directory step)",
        (lang) => {
            const steps = QUICK_START_COPY[lang].connect.tabs.claude.steps;
            const kindsOf = (i: number) => (steps[i].show ?? []).map((x) => x.kind);
            expect(kindsOf(0)).toEqual([]);
            const by = kindsOf(1);
            expect(by.indexOf("address")).toBe(0);
            expect(by.indexOf("clip")).toBe(1);
            expect(steps.flatMap((s) => s.show ?? []).filter((x) => x.kind === "clip")).toEqual([
                { kind: "clip", name: "claude-add-connector" },
            ]);
        }
    );

    it.each(["en", "ja"] as const)(
        "%s: on the Connecting guide the by-address film has its own by-address step",
        (lang) => {
            const steps = GUIDES.connecting;
            const withFilm = steps.filter((s) => s.clip === "claude-add-connector");
            expect(withFilm).toHaveLength(1);
            expect(withFilm[0].shot).toBeUndefined();
            expect(steps[0].clip).toBeUndefined();
            expect(withFilm[0][lang].title).toBe(
                lang === "en"
                    ? "Directory limited? Add the address"
                    : "ディレクトリが使えないときは、アドレスで追加"
            );
        }
    );
});
