/**
 * /about (MIP-1258) with the press section (MIP-1264): the route answers 200 with its own title in
 * both languages, every file it offers for download exists, the founder's name and bio are shown,
 * and the forbidden words stay out.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { pageBodies, type RenderedText } from "../../scripts/lpSeo";
import { createSpaServer } from "../../scripts/serve-spa.mjs";
import AboutPage from "../lp/AboutPage";
import articlesManifest from "../lp/blog/articles.json";
import { ABOUT_COPY } from "../lp/copy/about";
import { SHOT_NAMES } from "../lp/kit/shots";
import { buildSeoPages } from "../lp/seo/pageHeads";
import { ABOUT_META } from "../lp/seo/pageMeta";
import { renderAll } from "../lp/seo/prerender";
import { routeFor } from "../lp/seo/routes";

const root = resolve(__dirname, "../..");
const template = readFileSync(join(root, "index.html"), "utf8");
const articles = articlesManifest as Parameters<typeof buildSeoPages>[1];

const everyString = (v: unknown): string[] =>
    typeof v === "string"
        ? [v]
        : Array.isArray(v)
          ? v.flatMap(everyString)
          : v && typeof v === "object"
            ? Object.values(v).flatMap(everyString)
            : [];

let dist: string;
let server: Server;
let base: string;
let rendered: RenderedText[];

beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "genos-about-"));
    writeFileSync(join(dist, "index.html"), template);
    rendered = await renderAll();
    // The static render chooses each language by writing it here; the page tests start unset.
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    const pages = buildSeoPages(template, articles, {}, pageBodies(root, rendered));
    for (const p of pages) {
        mkdirSync(dirname(join(dist, p.file)), { recursive: true });
        writeFileSync(join(dist, p.file), p.html);
    }
    writeFileSync(
        join(dist, "_seo", "manifest.json"),
        JSON.stringify(pages.map(({ path, lang, file }) => ({ path, lang, file })))
    );
    server = createSpaServer(dist);
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 120_000);

afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true, force: true });
});

describe("/about route", () => {
    it("is a public toggle route", () => {
        expect(routeFor("/about")?.langs).toBe("toggle");
    });

    it.each([
        ["en", "/about"],
        ["ja", "/about?lang=ja"],
        ["ja", "/ja/about"],
    ] as const)(
        "%s: is in the manifest and answers 200 with its own title",
        async (lang, target) => {
            const res = await fetch(base + target);
            expect(res.status).toBe(200);
            const doc = new DOMParser().parseFromString(await res.text(), "text/html");
            expect(doc.title).toBe(ABOUT_META[lang].title);
            expect(doc.title).not.toBe(template.match(/<title>([^<]*)<\/title>/)?.[1]);
        }
    );

    it.each([
        ["en", "/about"],
        ["ja", "/ja/about"],
    ] as const)("%s: serves the page's own words without JavaScript", async (lang, target) => {
        const doc = new DOMParser().parseFromString(
            await (await fetch(base + target)).text(),
            "text/html"
        );
        const served = doc.querySelector("[data-page-static]")?.textContent ?? "";
        const c = ABOUT_COPY[lang];
        for (const words of [c.title, c.lead, c.whoSub, c.press.shortText]) {
            expect(served).toContain(words);
        }
    });
});

const page = (entry = "/about") =>
    render(
        <MemoryRouter initialEntries={[entry]}>
            <AboutPage />
        </MemoryRouter>
    );

describe("about copy", () => {
    it.each(["en", "ja"] as const)("%s: screenshots offered for download exist", (lang) => {
        for (const { name } of ABOUT_COPY[lang].press.shotItems) {
            expect(SHOT_NAMES).toContain(name);
            for (const file of [`${name}.webp`, `${name}@2x.webp`]) {
                const path = resolve(root, `public/lp/shots/${lang}/${file}`);
                expect(existsSync(path), path).toBe(true);
            }
        }
    });

    it("keeps the two English descriptions near 50 and 150 words", () => {
        const { shortText, longText } = ABOUT_COPY.en.press;
        const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
        expect(words(shortText)).toBeGreaterThanOrEqual(42);
        expect(words(shortText)).toBeLessThanOrEqual(55);
        expect(words(longText.join(" "))).toBeGreaterThanOrEqual(135);
        expect(words(longText.join(" "))).toBeLessThanOrEqual(165);
    });

    it("keeps the forbidden words out, in copy and meta", () => {
        const forbidden =
            /ChatGPT|OpenAI|Gemini|Cursor|Secretary|秘書|only Genos|Genosだけ|\$|USD|円|Slackより|better than/i;
        for (const lang of ["en", "ja"] as const) {
            for (const s of [...everyString(ABOUT_COPY[lang]), ...everyString(ABOUT_META[lang])]) {
                expect(s, s).not.toMatch(forbidden);
            }
        }
    });
});

describe("AboutPage", () => {
    it("shows the founder's name and bio, with no placeholder and no photo", () => {
        const { container } = page();
        const who = container.querySelector("#who")!;
        expect(who.textContent).toContain(ABOUT_COPY.en.founderName);
        expect(who.textContent).toContain(ABOUT_COPY.en.founderBio);
        expect(container.querySelector("[data-placeholder]")).toBeNull();
        expect(who.querySelector("img")).toBeNull();
    });

    it("links a way to reach a person and the press section", () => {
        const { container } = page();
        for (const href of [
            "mailto:genos.support@genosai.dev",
            "/contact",
            "/contact?topic=press",
            "/compare",
            "#who",
        ]) {
            expect(container.querySelector(`a[href="${href}"]`), href).not.toBeNull();
        }
        expect(container.querySelector("section#press")).not.toBeNull();
        expect(container.querySelector('footer a[href="/about#press"]')).not.toBeNull();
    });

    it("names each screenshot link as a download", () => {
        const { getByRole } = page();
        for (const { label } of ABOUT_COPY.en.press.shotItems) {
            expect(getByRole("link", { name: `Download: ${label}` })).toBeTruthy();
        }
    });

    it("offers files that exist", () => {
        const { container } = page();
        const files = [...container.querySelectorAll<HTMLAnchorElement>("a[download]")].map(
            (a) => a.getAttribute("href") ?? ""
        );
        expect(files.length).toBeGreaterThanOrEqual(9);
        for (const href of files) {
            expect(existsSync(join(root, "public", href)), href).toBe(true);
        }
    });

    it("copies a description and says so on the button", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
        });
        const { getByRole } = page();
        const button = getByRole("button", { name: "Copy: Short" });
        fireEvent.click(button);
        await waitFor(() => expect(button.textContent).toContain("Copied"));
        expect(writeText).toHaveBeenCalledWith(ABOUT_COPY.en.press.shortText);
        // It goes back, so a second press is visible too.
        await waitFor(() => expect(button.textContent).toBe("Copy"), { timeout: 4000 });
    });

    it("tells the visitor to select the text when copying fails", async () => {
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
        });
        const { getByRole, findByText } = page();
        fireEvent.click(getByRole("button", { name: "Copy: Long" }));
        expect(await findByText(ABOUT_COPY.en.press.copyFailed)).toBeTruthy();
    });
});
