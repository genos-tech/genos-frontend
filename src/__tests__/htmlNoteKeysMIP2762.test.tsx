// MIP-2762: while an HTML note's page has the focus the app gets no keydown. The page's first script
// passes Cmd/Ctrl chords on; the viewer replays one on `document` only for its own frame and nonce.
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HtmlNoteView } from "../features/notes/common/components/HtmlNoteView";
import { HTML_NOTE_KEY_KEY } from "../features/notes/common/utils/htmlNote";
import { matchesShortcut } from "../shortcuts";

const load = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("../features/notes/common/services/loadHtmlNote", () => ({
    loadHtmlNoteFrame: (...args: unknown[]) => load.fn(...args),
}));

const NONCE = "0123abcd0123abcd0123abcd0123abcd";

const show = async () => {
    load.fn.mockResolvedValue({
        url: "https://api.example.test/h/tok-1",
        nonce: NONCE,
        rev: 1,
        size: 100,
        warnings: [],
        savedAt: "",
        links: false,
    });
    render(
        <CssVarsProvider>
            <HtmlNoteView accessToken="tok" noteId={7} noteType={1} title="Board" isActive />
        </CssVarsProvider>
    );
    await act(async () => void (await Promise.resolve()));
    return document.querySelector("iframe") as HTMLIFrameElement;
};

const post = (source: MessageEventSource | null, data: unknown) =>
    act(() => {
        window.dispatchEvent(new MessageEvent("message", { data, source }));
    });

// jsdom's platform is not a Mac, so the Spotlight chord is Ctrl+K.
const chord = { key: "k", code: "KeyK", meta: false, ctrl: true, alt: false, shift: false };

const seen: boolean[] = [];
const onKey = (e: KeyboardEvent) => seen.push(matchesShortcut("global.spotlight", e));
document.addEventListener("keydown", onKey);

afterEach(() => {
    seen.length = 0;
    cleanup();
});

describe("a shortcut pressed inside an HTML note", () => {
    it("is replayed on the document, where the app's shortcuts listen", async () => {
        const el = await show();
        post(el.contentWindow, { [HTML_NOTE_KEY_KEY]: chord, nonce: NONCE });
        expect(seen).toEqual([true]);
    });

    it("leaves a lone modifier and the page's own editing keys alone", async () => {
        const el = await show();
        for (const press of [
            { key: "Control", code: "ControlLeft" },
            { key: "z", code: "KeyZ" },
            { key: "Z", code: "KeyZ", shift: true },
            { key: "Enter", code: "Enter" },
        ]) {
            post(el.contentWindow, { [HTML_NOTE_KEY_KEY]: { ...chord, ...press }, nonce: NONCE });
        }
        expect(seen).toEqual([]);
    });

    it("is ignored without the nonce, from another window, or without Cmd/Ctrl", async () => {
        const el = await show();
        post(el.contentWindow, { [HTML_NOTE_KEY_KEY]: chord });
        post(el.contentWindow, { [HTML_NOTE_KEY_KEY]: chord, nonce: "guess" });
        post(window, { [HTML_NOTE_KEY_KEY]: chord, nonce: NONCE });
        post(el.contentWindow, { [HTML_NOTE_KEY_KEY]: { ...chord, ctrl: false }, nonce: NONCE });
        post(el.contentWindow, { [HTML_NOTE_KEY_KEY]: "k", nonce: NONCE });
        expect(seen).toEqual([]);
    });
});
