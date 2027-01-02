/**
 * MIP-3265: the Genos plugin is in Claude's plugin directory. For claude.ai and Claude Desktop the
 * skills now come from there, and the release zip is only the fallback ("instead", never as well).
 * Claude Code keeps our own marketplace.
 */
import { readFileSync } from "node:fs";
import { render, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { connectApp } from "../i18n/locales/en/connectApp";
import { QUICK_START_COPY } from "../lp/copy/quickStart";
import DevelopersPage from "../lp/DevelopersPage";
import { CLAUDE_PLUGIN_DIRECTORY_URL, PLUGIN_COMMANDS, PLUGIN_ZIP_URL } from "../utils/mcpConnect";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

const quickStart = (lang: "en" | "ja") => QUICK_START_COPY[lang].connect.tabs.claude.after ?? "";

/** The passages that tell a claude.ai or Claude Desktop reader how to get the skills. */
const WITH_FALLBACK: Record<string, [string, RegExp]> = {
    "quick start (en)": [quickStart("en"), /instead/],
    "quick start (ja)": [quickStart("ja"), /代わりに/],
    "manual (en)": [read("../manual/en/connecting.md"), /instead/],
    "manual (ja)": [read("../manual/ja/connecting.md"), /代わりに/],
};

describe("the Genos plugin in Claude's plugin directory (MIP-3265)", () => {
    it("the address is the public link from the portal, as given", () => {
        expect(CLAUDE_PLUGIN_DIRECTORY_URL).toBe(
            "https://claude.ai/customize/plugins/id/b148d850-07a6-453e-9d75-ac961d86c1fa%40anthropic-plugin-directory?via=directory"
        );
    });

    it.each(Object.keys(WITH_FALLBACK))("%s: the directory first, the zip instead", (name) => {
        const [text, instead] = WITH_FALLBACK[name];
        const directory = text.indexOf(CLAUDE_PLUGIN_DIRECTORY_URL);
        const upload = text.indexOf("Upload plugin");
        expect(directory).toBeGreaterThan(-1);
        expect(upload).toBeGreaterThan(directory);
        expect(text.slice(directory, upload)).toMatch(instead);
    });

    it.each(["../lp/blog/articles/ai-work-log.md", "../lp/blog/articles/ai-work-log-ja.md"])(
        "%s points claude.ai readers at the directory, not at an upload",
        (path) => {
            const text = read(path);
            expect(text).toContain(CLAUDE_PLUGIN_DIRECTORY_URL);
            expect(text).not.toMatch(/upload it|アップロード/i);
        }
    );

    it("/developers: the directory link, then the zip as a fallback, both in a new tab", () => {
        const { container } = render(
            <MemoryRouter>
                <DevelopersPage />
            </MemoryRouter>
        );
        const page = within(container);
        const plugin = page.getByRole("link", { name: connectApp.pluginDirectoryLink });
        const zip = page.getByRole("link", { name: connectApp.pluginZipLink });
        expect(plugin.getAttribute("href")).toBe(CLAUDE_PLUGIN_DIRECTORY_URL);
        expect(zip.getAttribute("href")).toBe(PLUGIN_ZIP_URL);
        for (const link of [plugin, zip]) {
            expect(link.getAttribute("target")).toBe("_blank");
            expect(link.getAttribute("rel")).toContain("noopener");
        }
        expect(
            plugin.compareDocumentPosition(zip) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it("Claude Code still installs from our own marketplace", () => {
        expect(PLUGIN_COMMANDS[0]).toContain("genos-tech/genos-claude-plugin");
        expect(connectApp.claudeCodeSteps.join(" ")).not.toMatch(/directory/i);
    });
});
