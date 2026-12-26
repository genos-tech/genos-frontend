/**
 * A comment is written and shown in a small BlockNote editor that sits INSIDE the note or task
 * body editor, so `.bn-note-body-box-light .bn-editor` and its kin reach it too unless they say
 * otherwise. Those rules size and lay out the body: the margin under the title row, the height,
 * the padding, "do not wrap". A comment takes none of that.
 *
 * jsdom lays nothing out, but it does match selectors: every rule of App.css that styles a body's
 * editor is matched against the two real DOM shapes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const appCss = readFileSync(join(__dirname, "..", "App.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    ""
);

/** Split a selector list on its top-level commas. */
const splitList = (list: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let part = "";
    for (const char of list) {
        if (char === "(") depth += 1;
        if (char === ")") depth -= 1;
        if (char === "," && depth === 0) {
            parts.push(part);
            part = "";
        } else {
            part += char;
        }
    }
    parts.push(part);
    return parts.map((selector) => selector.trim().replace(/\s+/g, " ")).filter(Boolean);
};

/** Every selector that styles an editor (or something in it) by way of the box around a body. */
const BODY_EDITOR_SELECTORS = [...appCss.matchAll(/([^{}]+)\{/g)]
    .map((match) => match[1].split(";").pop()!.trim())
    .filter((prelude) => !prelude.startsWith("@"))
    .flatMap(splitList)
    .filter((selector) => /\.bn-(note-body-box|task-body-box|unwrap)/.test(selector))
    .filter((selector) => selector.includes(".bn-editor"))
    .map((selector) => selector.replace(/::(before|after)$/, ""));

const editorHtml = (id: string) => `
    <div class="bn-editor" id="${id}">
        <div class="ProseMirror">
            <div class="bn-block-content" data-content-type="codeBlock">
                <pre><code class="bn-inline-content"><img /></code></pre>
            </div>
        </div>
    </div>`;

const BOXES = ["note-body-box-light", "note-body-box-dark"]
    .concat("task-body-box-light", "task-body-box-dark")
    .map((box) => `bn-${box}`);

const host = document.createElement("div");
document.body.appendChild(host);
afterAll(() => host.remove());

/** A body with a comment card open in it, as BlockNote nests them, every toggle on. */
const mount = (box: string) => {
    host.innerHTML = `
        <div class="note-editor-pool-fill">
            <div class="${box} bn-unwrap-all bn-unwrap-code">
                <div class="bn-root bn-container bn-box">
                    ${editorHtml("body")}
                    <div class="bn-thread">
                        <div class="bn-root bn-container bn-comment-editor">
                            ${editorHtml("comment")}
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    const all = (id: string) => [
        host.querySelector(`#${id}`)!,
        ...host.querySelectorAll(`#${id} *`),
    ];
    return { body: all("body"), comment: all("comment") };
};

describe("a comment editor takes no style of the body around it", () => {
    it("finds the body editor rules", () => {
        expect(BODY_EDITOR_SELECTORS.length).toBeGreaterThan(10);
    });

    it.each(BOXES)("%s", (box) => {
        const { comment } = mount(box);
        const reaching = BODY_EDITOR_SELECTORS.filter((selector) =>
            comment.some((element) => element.matches(selector))
        );
        expect(reaching).toEqual([]);
    });

    // The other half: keeping comments out must not keep the body out.
    it.each(BOXES)("%s still styles its own editor", (box) => {
        const { body } = mount(box);
        const kind = box.includes("note") ? "note" : "task";
        const own = BODY_EDITOR_SELECTORS.filter((selector) =>
            body.some((element) => element.matches(selector))
        );
        expect(own.some((selector) => selector.includes(`bn-${kind}-body-box`))).toBe(true);
        expect(own.some((selector) => selector.includes("bn-unwrap-all"))).toBe(true);
    });
});

describe("the comment card", () => {
    const rule = (selector: string): string => {
        const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, "m").exec(appCss);
        if (!match) throw new Error(`no rule for ${selector}`);
        return match[1];
    };

    it("is never wider than the screen", () => {
        expect(rule(".bn-thread")).toContain("max-width: min(420px, calc(100vw - 16px));");
        expect(rule("html .bn-mantine .bn-thread")).toContain(
            "min-width: min(350px, calc(100vw - 16px));"
        );
    });

    it("keeps a comment's actions off its author's name in a right-to-left language", () => {
        const selector =
            '[dir="rtl"] .bn-thread-comment > .mantine-Group-root[style*="position: absolute"]';
        host.innerHTML = `
            <div dir="rtl"><div class="bn-thread-comment">
                <div class="mantine-Group-root" style="position: absolute; right: 0px;"></div>
                <div class="mantine-Group-root"></div>
            </div></div>`;
        expect(host.querySelectorAll(selector)).toHaveLength(1);
        expect(rule(selector)).toContain("left: 0 !important;");
        expect(rule(selector)).toContain("right: auto !important;");
    });
});
