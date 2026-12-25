import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tellWhenDrawn } from "../features/webPart/tellWhenDrawn";

// MIP-3743: the app times how long a page takes to show what it was opened for.

const said: string[] = [];
beforeEach(() => {
    said.length = 0;
    document.body.innerHTML = "";
    window.ReactNativeWebView = { postMessage: (message) => said.push(message) };
});
afterEach(() => {
    delete window.ReactNativeWebView;
    vi.useRealTimers();
});

const card = () => {
    const el = document.createElement("div");
    el.dataset.testid = "task-card";
    document.body.append(el);
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("telling the app that the content is there", () => {
    it("says so once, when it first appears", async () => {
        const stop = tellWhenDrawn();
        document.body.append(document.createElement("div"));
        await settled();
        expect(said).toEqual([]);
        card();
        await settled();
        card();
        await settled();
        expect(said).toEqual([JSON.stringify({ type: "drawn" })]);
        stop();
    });

    it("waits for the text: an editor with one empty line is not content", async () => {
        document.body.innerHTML = '<div class="bn-editor"><p><br></p></div>';
        const stop = tellWhenDrawn();
        await settled();
        expect(said).toEqual([]);
        document.querySelector(".bn-editor p")!.textContent = "The plan";
        await settled();
        expect(said).toHaveLength(1);
        stop();
    });

    it("takes an empty editor that can be typed in as loaded", async () => {
        document.body.innerHTML =
            '<div class="bn-editor" contenteditable="false"><p><br></p></div>';
        const stop = tellWhenDrawn();
        await settled();
        expect(said).toEqual([]);
        document.querySelector(".bn-editor")!.setAttribute("contenteditable", "true");
        await settled();
        expect(said).toHaveLength(1);
        stop();
    });

    it("says so at once when it is there already", () => {
        card();
        tellWhenDrawn()();
        expect(said).toHaveLength(1);
    });

    it("says nothing after it is told to stop", async () => {
        tellWhenDrawn()();
        card();
        await settled();
        expect(said).toEqual([]);
    });
});
