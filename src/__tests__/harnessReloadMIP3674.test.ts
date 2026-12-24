/**
 * MIP-3674: a harness page that lost a load to a network change on the machine (an interface
 * coming or going, as containers do) is loaded again before the test gives up on it.
 */
import { describe, expect, it } from "vitest";

import { Page } from "./browser/realBrowser";

/** A page whose DevTools socket is this object: it records what is sent and answers it. */
const fakePage = () => {
    const sent: string[] = [];
    const state = { rendersAfterReloads: 0 };
    let listener: (ev: { data: string }) => void = () => {};
    const emit = (msg: object) => listener({ data: JSON.stringify(msg) });
    const ws = {
        addEventListener: (_: string, l: typeof listener) => (listener = l),
        send: (raw: string) => {
            const { id, method, params } = JSON.parse(raw);
            sent.push(method);
            const rendered =
                sent.filter((m) => m === "Page.reload").length >= state.rendersAfterReloads;
            // The condition asked for, or (for a failure's report) a page state as text.
            const value = String(params.expression).startsWith("Boolean(") ? rendered : "{}";
            queueMicrotask(() => emit({ id, result: { result: { value } } }));
        },
    } as unknown as WebSocket;
    const lose = (errorText: string, requestId = "1") => {
        emit({
            method: "Network.requestWillBeSent",
            params: { requestId, request: { url: "http://127.0.0.1/src/a.tsx" } },
        });
        emit({ method: "Network.loadingFailed", params: { requestId, errorText } });
    };
    const reloads = () => sent.filter((m) => m === "Page.reload").length;
    const navigate = () =>
        emit({ method: "Page.frameNavigated", params: { frame: { id: "main" } } });
    return { page: new Page(ws), lose, navigate, reloads, state };
};

const CHANGED = "net::ERR_NETWORK_CHANGED";

describe("a load lost to a network change", () => {
    it("loads the page again while it has not rendered yet", async () => {
        const { page, lose, reloads, state } = fakePage();
        state.rendersAfterReloads = 1;
        lose(CHANGED);
        await page.waitFor("window.ready", "harness did not render", 1_000);
        expect(reloads()).toBe(1);
    });

    it("loads it once more for each further loss", async () => {
        const { page, lose, reloads, state } = fakePage();
        state.rendersAfterReloads = 2;
        lose(CHANGED);
        setTimeout(() => lose(CHANGED, "2"), 250);
        await page.waitFor("window.ready", "harness did not render", 2_000);
        expect(reloads()).toBe(2);
    });

    it("leaves a page alone once it has rendered: a test may have put state in it", async () => {
        const { page, lose, reloads, state } = fakePage();
        await page.waitFor("window.ready", "harness did not render", 1_000);
        state.rendersAfterReloads = 1;
        lose(CHANGED);
        await expect(page.waitFor("window.saved", "not saved", 300)).rejects.toThrow("not saved");
        expect(reloads()).toBe(0);
    });

    it("loads nothing again for any other failure", async () => {
        const { page, lose, reloads, state } = fakePage();
        state.rendersAfterReloads = 1;
        lose("net::ERR_FAILED");
        await expect(page.waitFor("window.ready", "harness did not render", 300)).rejects.toThrow(
            "net::ERR_FAILED"
        );
        expect(reloads()).toBe(0);
    });
});

describe("a page that moves to another document, by the test or by itself", () => {
    it("is loaded again like a fresh one until it has rendered", async () => {
        const { page, lose, navigate, reloads, state } = fakePage();
        await page.waitFor("window.ready", "harness did not render", 1_000);
        navigate();
        state.rendersAfterReloads = 1;
        lose(CHANGED);
        await page.waitFor("window.ready", "harness did not render", 1_000);
        expect(reloads()).toBe(1);
    });
});
