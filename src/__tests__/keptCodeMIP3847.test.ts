/** The view the phone app keeps names the code files it has (MIP-3847). */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const told = vi.fn();
let visit: number | null = 1;
vi.mock("../features/webPart/webPart", () => ({
    keptVisit: () => visit,
    tellApp: (message: unknown) => told(message),
}));

import { tellCodeFiles } from "../features/webPart/keptCode";

const stored = (paths: string[]) =>
    vi.stubGlobal("caches", {
        open: async () => ({
            keys: async () => paths.map((path) => ({ url: `https://genosai.dev${path}` })),
        }),
    });

beforeEach(() => {
    visit = 1;
    told.mockClear();
    vi.useFakeTimers();
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("the code files of the kept view", () => {
    test("are named to the app, code only", async () => {
        stored(["/assets/a.js", "/assets/logo.png", "/assets/b.css"]);
        tellCodeFiles();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(told).toHaveBeenCalledWith({
            type: "code-list",
            paths: ["/assets/a.js", "/assets/b.css"],
        });
    });

    test("are not named where there are none, or for a view the app does not keep", async () => {
        stored([]);
        tellCodeFiles();
        await vi.advanceTimersByTimeAsync(5_000);
        visit = null;
        stored(["/assets/a.js"]);
        tellCodeFiles();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(told).not.toHaveBeenCalled();
    });
});
