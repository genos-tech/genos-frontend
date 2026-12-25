/**
 * MIP-3840: the two small things the fix rests on. A request that may outlive the page, and a
 * shorter editor pause in the phone app's screens, which can be destroyed without a word.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    EDITOR_BODY_SYNC_DEBOUNCE_MS,
    editorBodySyncDelayMs,
} from "../components/editors/sub/bodySync";
import { sendAsPageGoes } from "../services/sendAsPageGoes";

const fetched = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(new Response()));

afterEach(() => {
    vi.unstubAllGlobals();
    delete window.ReactNativeWebView;
    sessionStorage.clear();
    fetched.mockClear();
});

describe("a write that may outlive the page", () => {
    it("asks the browser to keep it alive, signed in", () => {
        vi.stubGlobal("fetch", fetched);
        sendAsPageGoes("token", "PUT", "/task/", { task_id: 1 });

        expect(fetched.mock.calls[0][1]).toMatchObject({
            method: "PUT",
            keepalive: true,
            headers: { Authorization: "Bearer token" },
            body: '{"task_id":1}',
        });
    });

    it("sends a body too big to be kept alive as an ordinary request, not at all refused", () => {
        vi.stubGlobal("fetch", fetched);
        sendAsPageGoes("token", "PUT", "/task/", { content: "あ".repeat(25_000) });

        expect(fetched.mock.calls[0][1]).toMatchObject({ keepalive: false });
    });

    it("sends nothing when nobody is signed in", () => {
        vi.stubGlobal("fetch", fetched);
        sendAsPageGoes(null, "PUT", "/task/", {});

        expect(fetched).not.toHaveBeenCalled();
    });
});

describe("the editor's pause before it hands on the document", () => {
    it("is shorter in the phone app's screens than in a browser", () => {
        expect(editorBodySyncDelayMs()).toBe(EDITOR_BODY_SYNC_DEBOUNCE_MS);

        window.ReactNativeWebView = { postMessage: () => undefined };
        sessionStorage.setItem("genos-web-part", "description");

        expect(editorBodySyncDelayMs()).toBeLessThanOrEqual(500);
    });
});
