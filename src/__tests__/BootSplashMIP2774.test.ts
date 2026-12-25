// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { injectBody } from "../lp/seo/injectHead";

const html = readFileSync(resolve(__dirname, "../../index.html"), "utf8");
const splash = html.slice(html.indexOf('<div id="root">'), html.indexOf('src="/src/main.tsx"'));
const style = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));

describe("the boot splash in index.html (MIP-2774)", () => {
    it("is inside #root, so React's first render replaces it", () => {
        expect(splash).toContain('id="boot-splash" role="status" aria-label="Loading"');
        expect(splash.match(/<span><\/span>/g)).toHaveLength(3);
    });

    it("needs nothing from the network and no script", () => {
        expect(style).not.toMatch(/url\(|@import/);
        expect(splash).not.toMatch(/<img|<link|\son\w+=/);
        // The one inline script is the boot guard, which the CSP allows by its hash
        // (MIP-3879); the JSON-LD data block is not one.
        expect(html).not.toMatch(/<script\s*>/i);
        expect(html.match(/<script data-boot-guard>/g)).toHaveLength(1);
    });

    it("gives way to a public page's own text in the build", () => {
        const page = injectBody(html, "<h1>Plans</h1>");
        expect(page).toContain('<div id="root"><h1>Plans</h1></div>');
        expect(page).not.toContain('id="boot-splash" role');
    });
});
