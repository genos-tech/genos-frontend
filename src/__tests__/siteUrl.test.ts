/** Links that leave the page: the page's own address on a website, genosai.dev anywhere else. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";

import { siteUrl } from "../utils/siteUrl";

const at = (address: string) => {
    const { protocol, origin } = new URL(address);
    vi.stubGlobal("window", { location: { protocol, origin } });
};
afterEach(() => vi.unstubAllGlobals());

it.each([
    ["https://genosai.dev/workspace/chat", "https://genosai.dev/workspace/todo"],
    ["http://localhost:3000/", "http://localhost:3000/workspace/todo"],
    ["https://preview.example.test/x", "https://preview.example.test/workspace/todo"],
    // The page of a web part that ships inside the phone app.
    ["about:blank", "https://genosai.dev/workspace/todo"],
    ["file:///app/editor.html", "https://genosai.dev/workspace/todo"],
    ["genos-app://editor/", "https://genosai.dev/workspace/todo"],
])("on %s", (address, link) => {
    at(address);
    expect(siteUrl("/workspace/todo")).toBe(link);
});

it("is the only way a link is built from the page's address", () => {
    const src = join(__dirname, "..");
    const builders = readdirSync(src, { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
        .filter((file) => file !== join("utils", "siteUrl.ts"))
        .filter((file) =>
            /\$\{(window\.)?location\.origin\}|= window\.location\.origin;/.test(
                readFileSync(join(src, file), "utf8")
            )
        );
    expect(builders).toEqual([]);
});
