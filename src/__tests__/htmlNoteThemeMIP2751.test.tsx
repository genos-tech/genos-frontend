import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HtmlNoteView } from "../features/notes/common/components/HtmlNoteView";

const scheme = vi.hoisted(() => ({ mode: "light", systemMode: "light" }));

vi.mock("@mui/joy", async (original) => ({
    ...(await original<typeof import("@mui/joy")>()),
    useColorScheme: () => scheme,
}));

vi.mock("../features/notes/common/services/loadHtmlNote", () => ({
    loadHtmlNoteFrame: vi.fn().mockResolvedValue({
        url: "http://api.test/h/t",
        nonce: "n",
        rev: 1,
        links: false,
    }),
}));

const view = () => (
    <HtmlNoteView accessToken="tok" noteId={7} noteType={1} title="Board" isActive />
);

const frame = async () =>
    await vi.waitFor(() => {
        const el = document.querySelector("iframe");
        if (!el) throw new Error("no frame yet");
        return el;
    });

describe("HTML note frame follows the app theme", () => {
    afterEach(() => Object.assign(scheme, { mode: "light", systemMode: "light" }));

    it.each([
        ["light", "dark", "light"],
        ["dark", "light", "dark"],
        ["system", "dark", "dark"],
        ["system", "light", "light"],
    ])("app %s with system %s gives the frame %s", async (mode, systemMode, expected) => {
        Object.assign(scheme, { mode, systemMode });
        render(view());
        expect((await frame()).style.colorScheme).toBe(expected);
    });

    it("changes an open page with the theme, without loading it again", async () => {
        const { rerender } = render(view());
        const open = await frame();
        scheme.mode = "dark";
        rerender(view());
        expect(await frame()).toBe(open);
        expect(open.style.colorScheme).toBe("dark");
        expect(open.getAttribute("sandbox")).toBe("allow-scripts");
    });
});
