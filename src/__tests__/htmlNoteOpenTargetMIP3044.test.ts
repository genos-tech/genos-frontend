// MIP-3044: what a clicked link in a page may open. The page is untrusted: the viewer checks the
// address again, whatever the page's own script did.
import { describe, expect, it } from "vitest";

import { HTML_NOTE_LINK_MAX, htmlNoteOpenTarget } from "../features/notes/common/utils/htmlNote";

const APP = "https://app.example.test";
const TASK = "/workspace/tasks/project/3/task/9";

describe("htmlNoteOpenTarget", () => {
    it("passes an app route through as the path", () => {
        expect(htmlNoteOpenTarget(TASK, APP)).toBe(TASK);
    });

    it("passes an http(s) address on another origin through, as the parsed address", () => {
        expect(htmlNoteOpenTarget("https://example.com/docs?a=1#top", APP)).toBe(
            "https://example.com/docs?a=1#top"
        );
        expect(htmlNoteOpenTarget("http://example.com", APP)).toBe("http://example.com/");
        expect(htmlNoteOpenTarget("HTTPS://Example.COM/x", APP)).toBe("https://example.com/x");
        // The same host on another port or scheme is another origin.
        expect(htmlNoteOpenTarget("http://app.example.test/x", APP)).toBe(
            "http://app.example.test/x"
        );
    });

    it("takes the full address of an app route as the route", () => {
        expect(htmlNoteOpenTarget(`${APP}${TASK}`, APP)).toBe(TASK);
    });

    it("refuses an address on the app's own origin that is not an app route", () => {
        for (const bad of [
            `${APP}/signin`,
            `${APP}/workspace/settings`,
            `${APP}${TASK}?next=//evil`,
            `${APP}${TASK}#x`,
            `${APP}/workspace/../signin`,
            `${APP}/workspace/tasks/project/1/../2`,
            APP,
            `${APP}/`,
        ]) {
            expect(htmlNoteOpenTarget(bad, APP), bad).toBeNull();
        }
    });

    it("refuses every scheme but http and https, and anything that is not an absolute address", () => {
        for (const bad of [
            "javascript:alert(1)",
            "JaVaScRiPt:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "blob:https://example.com/x",
            "file:///etc/passwd",
            "mailto:a@example.com",
            "tel:123",
            "//evil.example/x",
            "/signin",
            "/workspace/settings",
            "example.com",
            "#top",
            "",
            " https://example.com",
            "ftp://example.com/",
        ]) {
            expect(htmlNoteOpenTarget(bad, APP), JSON.stringify(bad)).toBeNull();
        }
    });

    it("refuses credentials, whitespace and control characters, and an overlong address", () => {
        for (const bad of [
            "https://user:pw@example.com/",
            "https://user@example.com/",
            "https://example.com/a b",
            "https://example.com/a\nb",
            "https://example.com/a\tb",
            "https://example.com/a\u0000b",
            "https://example.com/a\u007fb",
            "https://example.com/ ",
            "https:///nohost",
            `https://example.com/${"a".repeat(HTML_NOTE_LINK_MAX)}`,
        ]) {
            expect(htmlNoteOpenTarget(bad, APP), JSON.stringify(bad)).toBeNull();
        }
        expect(
            htmlNoteOpenTarget(`https://example.com/${"a".repeat(HTML_NOTE_LINK_MAX - 20)}`, APP)
        ).not.toBeNull();
    });

    it("refuses what is not a string", () => {
        for (const bad of [42, null, undefined, {}, ["https://example.com"], true]) {
            expect(htmlNoteOpenTarget(bad, APP)).toBeNull();
        }
    });
});
