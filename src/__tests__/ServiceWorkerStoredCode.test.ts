// @vitest-environment node
/**
 * `public/sw.js`: which stored code files are dropped. The real worker file is loaded into a
 * simulated ServiceWorkerGlobalScope, as in `ServiceWorkerCaching.test.ts`.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

const SW_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../public/sw.js");
const ORIGIN = "https://app.test";

type Handler = (event: unknown) => void;
type Files = string[];

const shellOf = (build: string, refs: Files = []) =>
    `<html><head><meta name="genos-build" content="${build}">` +
    refs.map((f) => `<link rel="modulepreload" crossorigin href="${f}">`).join("") +
    `</head></html>`;

const pathOf = (key: string | Request) =>
    new URL(typeof key === "string" ? key : key.url, ORIGIN).pathname;

function makeCaches() {
    const stores = new Map<string, Map<string, Response>>();
    const open = async (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name)!;
        return {
            put: async (key: string | Request, res: Response) => void store.set(pathOf(key), res),
            match: async (key: string | Request) => store.get(pathOf(key))?.clone(),
            keys: async () => [...store.keys()].map((path) => new Request(ORIGIN + path)),
            delete: async (key: string | Request) => store.delete(pathOf(key)),
        };
    };
    return { stores, api: { open } };
}

/** A window that answers "which build are you?", or stays silent (`null`). */
const tab = (build: string | null) => ({
    url: `${ORIGIN}/workspace`,
    postMessage: vi.fn((message: { type: string }, transfer?: MessagePort[]) => {
        if (message.type === "which-build" && build !== null)
            transfer?.[0]?.postMessage({ build });
    }),
});

function setup() {
    const caches = makeCaches();
    const listeners = new Map<string, Handler>();
    const state = { list: null as unknown, offline: false, tabs: [] as ReturnType<typeof tab>[] };
    const fetchImpl = vi.fn(async (input: string) => {
        if (state.offline) throw new Error("offline");
        if (pathOf(input) !== "/build-files.json") throw new Error(`unexpected ${input}`);
        return new Response(
            typeof state.list === "string" ? state.list : JSON.stringify(state.list)
        );
    });
    const self = {
        addEventListener: (type: string, fn: Handler) => listeners.set(type, fn),
        skipWaiting: vi.fn(),
        clients: { claim: vi.fn(), matchAll: vi.fn(async () => state.tabs) },
        location: { origin: ORIGIN },
    };
    new Function("self", "caches", "fetch", readFileSync(SW_PATH, "utf-8"))(
        self,
        caches.api,
        fetchImpl
    );

    const stored = () => [...(caches.stores.get("genos-assets-v1")?.keys() ?? [])].sort();
    const store = async (...files: Files) => {
        const cache = await caches.api.open("genos-assets-v1");
        for (const file of files) await cache.put(ORIGIN + file, new Response(file));
    };
    const cacheShell = async (html: string) => {
        await (await caches.api.open("genos-shell-v1")).put("/", new Response(html));
    };
    const ask = async (build: unknown) => {
        const waits: Promise<unknown>[] = [];
        listeners.get("message")?.({
            data: { type: "drop-unused-code", build },
            waitUntil: (p: Promise<unknown>) => waits.push(p),
        });
        await Promise.all(waits);
    };
    /** The app of `build` (made of `files`) is loaded, with one window, and asks. */
    const run = async (build: string, files: Files, tabs = [tab(build)]) => {
        await store(...files);
        await cacheShell(shellOf(build, files.slice(0, 1)));
        state.list = { build, files };
        state.tabs = tabs;
        await ask(build);
    };
    return { state, stored, store, cacheShell, ask, run };
}

const V1 = ["/assets/app-1.js", "/assets/chat-1.js", "/assets/vendor.js"];
const V2 = ["/assets/app-2.js", "/assets/chat-2.js", "/assets/vendor.js"];
const V3 = ["/assets/app-3.js", "/assets/chat-3.js", "/assets/vendor.js"];
const all = (...sets: Files[]) => [...new Set(sets.flat())].sort();

describe("sw.js: stored code files", () => {
    it("drops what neither this build nor the one before uses", async () => {
        const sw = setup();
        await sw.run("b1", V1);
        await sw.run("b2", V2);
        expect(sw.stored()).toEqual(all(V1, V2));
        await sw.run("b3", V3);
        expect(sw.stored()).toEqual(all(V2, V3));
    });

    it("drops nothing while it knows one build only", async () => {
        const sw = setup();
        await sw.store("/assets/unknown-0.js");
        await sw.run("b1", V1);
        expect(sw.stored()).toEqual(all(V1, ["/assets/unknown-0.js"]));
    });

    it("keeps the count bounded over many builds", async () => {
        const sw = setup();
        for (let i = 0; i < 20; i++)
            await sw.run(`b${i}`, [`/assets/app-${i}.js`, `/assets/x-${i}.js`]);
        expect(sw.stored()).toHaveLength(4);
    });

    it("works with several windows of the same build", async () => {
        const sw = setup();
        await sw.run("b1", V1);
        await sw.run("b2", V2);
        await sw.run("b3", V3, [tab("b3"), tab("b3")]);
        expect(sw.stored()).toEqual(all(V2, V3));
    });

    it.each([
        ["runs another build", "b1"],
        ["does not answer", null],
    ])("drops nothing while another window %s", async (_name, other) => {
        const sw = setup();
        await sw.run("b1", V1);
        await sw.run("b2", V2);
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
            const done = sw.run("b3", V3, [tab("b3"), tab(other)]);
            await vi.advanceTimersByTimeAsync(10_000);
            // The silent window's time has run out.
            await done;
        } finally {
            vi.useRealTimers();
        }
        expect(sw.stored()).toEqual(all(V1, V2, V3));
    });

    const prepared = async () => {
        const sw = setup();
        await sw.run("b1", V1);
        await sw.run("b2", V2);
        await sw.store(...V3);
        await sw.cacheShell(shellOf("b3", [V3[0]]));
        sw.state.list = { build: "b3", files: V3 };
        sw.state.tabs = [tab("b3")];
        return sw;
    };

    it.each([
        ["offline", (s: Awaited<ReturnType<typeof prepared>>) => void (s.state.offline = true)],
        ["the list is a page, not a list", (s) => void (s.state.list = "<html></html>")],
        ["the list is empty", (s) => void (s.state.list = { build: "b3", files: [] })],
        [
            "the list names something outside /assets/",
            (s) => void (s.state.list = { build: "b3", files: [...V3, "/index.html"] }),
        ],
        [
            "the server has a newer build",
            (s) => void (s.state.list = { build: "b4", files: ["/assets/app-4.js"] }),
        ],
        ["the offline page is of another build", (s) => s.cacheShell(shellOf("b4"))],
        ["the offline page names no build", (s) => s.cacheShell("<html></html>")],
        [
            "the offline page uses a file the list lacks",
            (s) => s.cacheShell(shellOf("b3", ["/assets/other.js"])),
        ],
    ] as [string, (s: Awaited<ReturnType<typeof prepared>>) => void | Promise<void>][])(
        "drops nothing when %s",
        async (_name, change) => {
            const sw = await prepared();
            await change(sw);
            await sw.ask("b3");
            expect(sw.stored()).toEqual(all(V1, V2, V3));
        }
    );

    it("drops nothing when there is no window or no build in the request", async () => {
        const sw = await prepared();
        sw.state.tabs = [];
        await sw.ask("b3");
        sw.state.tabs = [tab("b3")];
        await sw.ask(undefined);
        expect(sw.stored()).toEqual(all(V1, V2, V3));
    });

    it("counts a build deployed again as the current one", async () => {
        const sw = setup();
        await sw.run("b1", V1);
        await sw.run("b2", V2);
        await sw.run("b1", V1);
        await sw.run("b3", V3);
        expect(sw.stored()).toEqual(all(V1, V3));
    });
});
