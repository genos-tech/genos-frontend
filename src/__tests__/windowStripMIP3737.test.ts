/**
 * The window strip of the Mac app (MIP-3737). The app hides the macOS title bar and marks <html>
 * with `data-window-strip`; the page draws the strip. A browser, a phone and an app that still has
 * the title bar (it already has `window.genosDesktop`) never set the mark and must see no change.
 * jsdom lays nothing out, so this pins the rules; the look was checked in a real browser.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "..");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");
const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const css = noComments(read("index.css"));
const lp = noComments(read("lp/kit/lp.css"));

/** Every rule as [selector, declarations]; an at-rule's own line is dropped. */
const rules = (text: string): [string, string][] =>
    [...text.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]]);

const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sources(path);
        return /\.(tsx?|css)$/.test(entry.name) ? [path] : [];
    });

describe("without the mark nothing changes", () => {
    it("draws the strip, reserves its height and sets drag areas only under the mark", () => {
        for (const text of [css, lp]) {
            for (const [selector, body] of rules(text)) {
                if (/app-region|--window-strip-h\s*:|height: var\(--window-strip-h\)/.test(body)) {
                    expect(selector).toContain(":root[data-window-strip]");
                }
            }
        }
        expect(css).toContain("--window-strip-h: 38px");
    });

    it("keeps the top inset of phones and browsers as it was", () => {
        expect(css).toContain(
            "--app-top-inset: calc(env(safe-area-inset-top, 0px) + var(--huddle-bar-h, 0px));"
        );
    });

    it("reads the height with 0px as the answer when there is no strip", () => {
        for (const path of sources(SRC)) {
            const text = noComments(readFileSync(path, "utf8"));
            for (const [selector, body] of path.endsWith(".css") ? rules(text) : [["", text]]) {
                if (selector.includes("data-window-strip")) continue;
                expect(body, path).not.toMatch(/var\(--window-strip-h\)/);
            }
        }
    });

    it("is switched on by the app alone: no code of the page sets or reads the mark", () => {
        const users = sources(SRC).filter(
            (path) =>
                !path.endsWith(".css") &&
                /data-window-strip|windowStrip/.test(noComments(readFileSync(path, "utf8")))
        );
        expect(users).toEqual([]);
    });
});

describe("with the mark", () => {
    const strip = rules(css).find(([s]) => s === ":root[data-window-strip] body::before")![1];

    it("draws the strip in the colours of the icon rail, which follow the theme", () => {
        expect(strip).toContain("background: var(--g-bg-subtle, transparent)");
        expect(strip).toContain("border-bottom: 1px solid var(--g-border, transparent)");
        const rail = read("components/layout/sidebar.tsx");
        expect(rail).toContain("background: g.bg.subtle");
        expect(rail).toContain("borderColor: g.border.default");
    });

    it("moves the window by the strip, and lets menus and dialogs that reach it be clicked", () => {
        expect(strip).toContain("-webkit-app-region: drag");
        const open = rules(css).filter(([, body]) => body.includes("-webkit-app-region: no-drag"));
        expect(open).toHaveLength(1);
        for (const part of ['[role="menu"]', '[role="listbox"]', '[role="tooltip"]', "dialog"]) {
            expect(open[0][0]).toContain(part);
        }
    });

    it("starts every page, the loading screens and the public pages below it", () => {
        expect(css).toContain(
            "--app-top-inset: calc(var(--window-strip-h) + var(--huddle-bar-h, 0px))"
        );
        const html = readFileSync(resolve(SRC, "../index.html"), "utf8");
        expect(html).toContain("padding-top: var(--window-strip-h, 0px);");
        const top = 'top: "var(--window-strip-h, 0px)"';
        expect(read("components/layout/ServiceSwitchLoader.tsx")).toContain(top);
        expect(read("features/huddle/HuddleBar.tsx")).toContain(top);
        const menu = rules(lp).find(([s]) => s === ".lp-menu")![1];
        expect(menu).toContain("inset: calc(64px + var(--window-strip-h, 0px)) 0 0");
    });
});
