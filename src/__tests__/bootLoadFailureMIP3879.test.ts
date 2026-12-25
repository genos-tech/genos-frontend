/** A start file that does not load: one more try, then words and a Reload button (MIP-3879). */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getLoadedMessages, loadLocale } from "../i18n/localeLoaders";
import type { Locale } from "../i18n/types";

const root = resolve(__dirname, "../..");
const html = readFileSync(join(root, "index.html"), "utf8");
const guardOf = (page: string) => /<script data-boot-guard>([\s\S]*?)<\/script>/.exec(page)?.[1];

const KEY = "genos-boot-retry";
const LOCALES: Locale[] = ["en", "ja", "zh", "es", "fr", "hi", "ar"];

/** One load of the page: the guard runs against a fresh document; storage outlives it. */
const openPage = ({
    language = "en-US",
    search = "",
    onLine = true,
    storage = window.sessionStorage as Pick<Storage, "getItem" | "setItem" | "removeItem">,
} = {}) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const win = new EventTarget();
    const reload = vi.fn();
    const location = {
        reload,
        search,
        origin: "https://genosai.dev",
        href: "https://genosai.dev/workspace",
    };
    new Function("window", "document", "location", "sessionStorage", "navigator", guardOf(html)!)(
        win,
        doc,
        location,
        storage,
        { onLine, language }
    );

    /** What the browser sends when a file of a tag does not load: the tag is the target. */
    const fileFails = (tag: "script" | "link", attrs: Record<string, string>) => {
        const el = doc.createElement(tag);
        for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
        const event = new Event("error");
        Object.defineProperty(event, "target", { value: el });
        win.dispatchEvent(event);
    };

    return {
        doc,
        win,
        reload,
        fileFails,
        startScriptFails: () => fileFails("script", { src: "/assets/index-abc.js" }),
        splash: () => doc.getElementById("boot-splash"),
        words: () => [...doc.querySelectorAll("#boot-splash p")].map((p) => p.textContent),
        button: () => doc.querySelector<HTMLButtonElement>("#boot-splash button"),
        /** React's first render: the content of `#root` is replaced. */
        appRenders: async () => {
            doc.getElementById("root")!.innerHTML = "<main>app</main>";
            await Promise.resolve();
        },
    };
};

beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    window.localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("a start file that does not load", () => {
    it("is tried again once, without the person doing anything", async () => {
        const first = openPage();
        first.startScriptFails();
        expect(first.words()).toEqual([]);
        expect(first.button()).toBeNull();
        vi.runAllTimers();
        expect(first.reload).toHaveBeenCalledTimes(1);

        const second = openPage();
        await second.appRenders();
        vi.runAllTimers();
        expect(second.reload).not.toHaveBeenCalled();
        expect(window.sessionStorage.getItem(KEY)).toBeNull();
    });

    it("shows words and a Reload button when it fails again, and does not loop", () => {
        const first = openPage();
        first.startScriptFails();
        vi.runAllTimers();

        for (let load = 0; load < 3; load++) {
            const next = openPage();
            next.startScriptFails();
            vi.runAllTimers();
            expect(next.reload).not.toHaveBeenCalled();
            expect(next.words()).toEqual([
                "Taking longer than expected?",
                "Still connecting to the server. On a slow connection this can take a moment.",
            ]);
            expect(next.button()?.textContent).toBe("Reload");
            expect(next.splash()?.getAttribute("role")).toBe("alert");
            expect(next.splash()?.querySelector("span")).toBeNull();
            next.button()!.click();
            expect(next.reload).toHaveBeenCalledTimes(1);
        }
    });

    it("reloads once when several files of one load fail", () => {
        const page = openPage();
        page.startScriptFails();
        page.fileFails("link", { rel: "stylesheet", href: "/assets/index-abc.css" });
        vi.runAllTimers();
        expect(page.reload).toHaveBeenCalledTimes(1);
        expect(page.words()).toEqual([]);
    });

    it("gives the next start its one try again after the app has started", async () => {
        openPage().startScriptFails();
        vi.runAllTimers();
        await openPage().appRenders();

        const later = openPage();
        later.startScriptFails();
        vi.runAllTimers();
        expect(later.reload).toHaveBeenCalledTimes(1);
    });

    it("keeps the guard when the app renders before the reload happens", async () => {
        const first = openPage();
        first.fileFails("link", { rel: "stylesheet", href: "/assets/index-abc.css" });
        await first.appRenders();
        expect(window.sessionStorage.getItem(KEY)).not.toBeNull();
    });

    it("counts a code part the app asks for before it has rendered", () => {
        const page = openPage();
        page.win.dispatchEvent(new Event("vite:preloadError"));
        vi.runAllTimers();
        expect(page.reload).toHaveBeenCalledTimes(1);
    });

    it("leaves a running app alone", async () => {
        const page = openPage();
        await page.appRenders();
        page.startScriptFails();
        page.win.dispatchEvent(new Event("vite:preloadError"));
        vi.runAllTimers();
        expect(page.reload).not.toHaveBeenCalled();
    });

    it("ignores other sites' files, early downloads, icons and errors in running code", () => {
        const page = openPage();
        page.fileFails("script", { src: "https://challenges.cloudflare.com/api.js" });
        page.fileFails("link", { rel: "modulepreload", href: "/assets/ja-abc.js" });
        page.fileFails("link", { rel: "icon", href: "/genos-logo.png" });
        page.win.dispatchEvent(new Event("error"));
        vi.runAllTimers();
        expect(page.reload).not.toHaveBeenCalled();
        expect(page.words()).toEqual([]);
    });

    it("shows the words without reloading when the try cannot be remembered", () => {
        const refuse = () => {
            throw new Error("blocked");
        };
        const page = openPage({
            storage: { getItem: refuse, setItem: refuse, removeItem: refuse },
        });
        page.startScriptFails();
        vi.runAllTimers();
        expect(page.reload).not.toHaveBeenCalled();
        expect(page.button()).not.toBeNull();
    });

    it("says offline when the device is offline, and reloads when the connection is back", () => {
        const page = openPage({ onLine: false });
        page.startScriptFails();
        vi.runAllTimers();
        expect(page.reload).not.toHaveBeenCalled();
        const t = getLoadedMessages("en").common.initialLoad;
        expect(page.words()).toEqual([t.offlineTitle, t.offlineBody]);
        expect(page.button()).toBeNull();
        page.win.dispatchEvent(new Event("online"));
        expect(page.reload).toHaveBeenCalledTimes(1);
    });
});

describe("the words of a failed start", () => {
    it.each(LOCALES)("are the app's own loading sentences in %s", async (locale) => {
        await loadLocale(locale);
        const t = getLoadedMessages(locale).common.initialLoad;
        window.sessionStorage.setItem(KEY, "1");
        window.localStorage.setItem("genos-locale", locale);
        const online = openPage();
        online.startScriptFails();
        expect(online.words()).toEqual([t.takingLonger, t.stillConnecting]);
        expect(online.button()?.textContent).toBe(t.reload);
        expect(online.splash()?.getAttribute("lang")).toBe(locale);
        expect(online.splash()?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");

        const offline = openPage({ onLine: false });
        offline.startScriptFails();
        expect(offline.words()).toEqual([t.offlineTitle, t.offlineBody]);
    });

    it("follow the app's order: the saved language, then ?lang=, then the browser's", () => {
        window.sessionStorage.setItem(KEY, "1");
        const lang = (options: Parameters<typeof openPage>[0]) => {
            const page = openPage(options);
            page.startScriptFails();
            return page.splash()?.getAttribute("lang");
        };
        // `localStorage` is the page's global: the guard reads the real one.
        expect(lang({ language: "fr-FR" })).toBe("fr");
        expect(lang({ language: "fr-FR", search: "?lang=ja" })).toBe("ja");
        window.localStorage.setItem("genos-locale", "hi");
        expect(lang({ language: "fr-FR", search: "?lang=ja" })).toBe("hi");
        window.localStorage.clear();
        expect(lang({ language: "de-DE" })).toBe("en");
    });
});

describe("the production security policy", () => {
    const dirs: string[] = [];
    afterEach(() => {
        for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
    });
    const scriptSrc = (builtPage?: string) => {
        const out = mkdtempSync(join(tmpdir(), "boot-guard-"));
        dirs.push(out);
        if (builtPage) writeFileSync(join(out, "index.html"), builtPage);
        execFileSync("node", [join(root, "scripts/generate-serve-config.mjs")], {
            env: { PATH: process.env.PATH ?? "", SERVE_CONFIG_OUT_DIR: out },
            stdio: "pipe",
        });
        return /script-src [^;]*/.exec(readFileSync(join(out, "serve.json"), "utf8"))![0];
    };
    const hashOf = (code: string) =>
        `'sha256-${createHash("sha256").update(code).digest("base64")}'`;

    it("allows the guard by its hash, not inline scripts in general", () => {
        expect(scriptSrc()).toContain(hashOf(guardOf(html)!));
        expect(scriptSrc()).not.toContain("'unsafe-inline'");
    });

    it("hashes the page the build wrote, where there is one", () => {
        expect(scriptSrc("<script data-boot-guard>built()</script>")).toContain(hashOf("built()"));
    });
});
