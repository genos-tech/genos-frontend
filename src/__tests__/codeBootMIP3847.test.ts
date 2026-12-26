/** The page the phone app opens to hand its view the web app's code (MIP-3847). */
import { createHash, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TextEncoder } from "node:util";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const SCRIPT = readFileSync(join(__dirname, "../../public/app/code-boot.js"), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

interface Setup {
    search?: string;
    inApp?: boolean;
    worker?: boolean;
}

/** Runs the page's script with a view's stand-ins around it. */
const open = ({ search = "", inApp = true, worker = true }: Setup = {}) => {
    const kept = new Map<string, Response>();
    const said: unknown[] = [];
    const gone: string[] = [];
    const listeners: ((event: { data: string }) => void)[] = [];
    const caches = {
        open: async () => ({
            put: async (path: string, response: Response) => void kept.set(path, response),
        }),
    };
    const register = vi.fn(async () => ({}));
    const navigator = worker
        ? { serviceWorker: { register, ready: Promise.resolve({}) } }
        : ({} as object);
    const window = {
        ...(inApp && {
            ReactNativeWebView: { postMessage: (m: string) => said.push(JSON.parse(m)) },
        }),
        caches,
        addEventListener: (_: string, heard: (event: { data: string }) => void) =>
            listeners.push(heard),
    };
    const location = { search, replace: (to: string) => gone.push(to) };
    new Function(
        "window",
        "location",
        "navigator",
        "caches",
        "crypto",
        "TextEncoder",
        "Response",
        SCRIPT
    )(window, location, navigator, caches, webcrypto, TextEncoder, Response);
    const tell = (message: object) =>
        listeners.forEach((heard) => heard({ data: JSON.stringify(message) }));
    return { kept, said, gone, tell, register };
};

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => vi.useRealTimers());

const NEXT = "/app/idle?team=1&kept=1";
const search = `?next=${encodeURIComponent(NEXT)}`;

describe("the page before the web app", () => {
    test("starts the worker, asks for the code, keeps it and goes on", async () => {
        const page = open({ search });
        await vi.waitFor(() => expect(page.said).toEqual([{ type: "code-wanted" }]));
        expect(page.register).toHaveBeenCalledWith("/sw.js");
        page.tell({ type: "code", files: [["/assets/a-1.js", sha("a();"), "a();"]] });
        page.tell({ type: "code", files: [["/assets/b-1.css", sha("b{}é"), "b{}é"]] });
        page.tell({ type: "code-done" });
        await vi.waitFor(() => expect(page.gone).toEqual([NEXT]));
        expect([...page.kept.keys()]).toEqual(["/assets/a-1.js", "/assets/b-1.css"]);
        const script = page.kept.get("/assets/a-1.js")!;
        expect(script.headers.get("Content-Type")).toBe("text/javascript");
        expect(await script.text()).toBe("a();");
        expect(await page.kept.get("/assets/b-1.css")!.text()).toBe("b{}é");
    });

    test("keeps no file that was changed or cut short, and nothing but code", async () => {
        const page = open({ search });
        await vi.waitFor(() => expect(page.said).toHaveLength(1));
        page.tell({
            type: "code",
            files: [
                ["/assets/changed.js", sha("a();"), "a(); steal();"],
                ["/assets/cut.js", sha("abcdef();"), "abc"],
                ["/index.html", sha("x"), "x"],
                ["/assets/page.html", sha("x"), "x"],
                ["/assets/good.js", sha("g();"), "g();"],
            ],
        });
        page.tell({ type: "code-done" });
        await vi.waitFor(() => expect(page.gone).toEqual([NEXT]));
        expect([...page.kept.keys()]).toEqual(["/assets/good.js"]);
    });

    test("goes only to a page of the app", async () => {
        for (const asked of ["https://example.com/", "//example.com/app/", "/signin"]) {
            const page = open({ search: `?next=${encodeURIComponent(asked)}`, inApp: false });
            expect(page.gone).toEqual(["/app/idle"]);
        }
    });

    test("goes on at once where no worker can run", () => {
        const page = open({ search, worker: false });
        expect(page.gone).toEqual([NEXT]);
        expect(page.said).toEqual([]);
    });

    test("goes on by itself when the app says nothing", async () => {
        const page = open({ search });
        await vi.waitFor(() => expect(page.said).toHaveLength(1));
        await vi.advanceTimersByTimeAsync(2_900);
        expect(page.gone).toEqual([]);
        await vi.advanceTimersByTimeAsync(200);
        expect(page.gone).toEqual([NEXT]);
    });
});
