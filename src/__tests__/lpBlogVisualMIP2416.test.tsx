/**
 * The blog is picture first and says why a feature matters (MIP-2416): every post opens with a
 * screenshot or a diagram, has a flow and headed sections, runs about 300 to 600 words (800 to 2400
 * characters in Japanese), and shows no picture that is not in the repo.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { listBlogArticles, listBlogArticlesFor } from "../lp/blog/blog";
import { BlogMarkdown } from "../lp/blog/BlogMarkdown";
import { pictureSize } from "../lp/blog/pictureSize";
import BlogPage from "../lp/BlogPage";

const publicFile = (path: string) => join(process.cwd(), "public", path);
const picturesIn = (body: string) =>
    [...body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);

/** Japanese has no spaces between words, so its length is counted in characters. */
const characters = (body: string) =>
    body
        .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
        .replace(/\]\([^)]+\)/g, "]")
        .replace(/\s/g, "").length;

/** The words a reader reads: not the picture's alt text or address. */
const words = (body: string) =>
    body
        .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
        .replace(/```flow|```|^- /gm, "")
        .split(/\s+/)
        .filter(Boolean).length;

/** Posts whose picture stands in for the flow block. */
const PICTURE_ONLY = new Set(["two-ai-agents-one-task", "two-ai-agents-one-task-ja"]);

/** Technical how-to posts (MIP-3347, MIP-3369, MIP-3404): longer, with their own headings, not the feature template. */
const HOW_TO = new Set([
    "claude-code-compact-vs-clear",
    "claude-code-compact-vs-clear-ja",
    "claude-md-vs-memory-vs-skills",
    "one-failed-cache-write-can-silence-yjs",
    "approve-button-is-not-a-lock",
    "several-claude-code-sessions-worktrees",
    "kanban-board-for-ai-agents",
    "where-agent-tasks-live",
    "claude-for-project-management",
    "decision-log-template",
    "how-i-keep-track-of-claude",
]);

describe("visual blog", () => {
    it.each(listBlogArticles().map((a) => [a.slug, a] as const))("%s", (_slug, article) => {
        expect(article.body).toMatch(/^(!\[[^\]]+\]\(\/lp\/|```flow\n)/);
        if (HOW_TO.has(article.slug)) {
            expect(article.body).toMatch(/^## .+$/m);
        } else if (article.language === "ja") {
            expect(characters(article.body)).toBeGreaterThanOrEqual(800);
            expect(characters(article.body)).toBeLessThanOrEqual(2400);
            expect(article.body).toMatch(/^## 何が難しいのか$/m);
            expect(article.body).toMatch(/^## 始め方$/m);
        } else {
            expect(words(article.body)).toBeGreaterThanOrEqual(300);
            expect(words(article.body)).toBeLessThanOrEqual(650);
            expect(article.body).toMatch(/^## Why it is hard$/m);
            expect(article.body).toMatch(/^## How to start$/m);
        }
        // The two-agents post shows the picture of its clip in place of the flow (MIP-3334).
        if (!PICTURE_ONLY.has(article.slug)) expect(article.body).toContain("```flow\n");
        for (const src of picturesIn(article.body)) {
            expect(existsSync(publicFile(src)), src).toBe(true);
            expect(pictureSize(src).width, src).toBeGreaterThan(0);
        }
        if (article.cover) {
            expect(existsSync(publicFile(article.cover)), article.cover).toBe(true);
        } else {
            expect(article.coverFlow?.length).toBeGreaterThan(1);
        }
    });

    // Prettier reads ```flow as Flow (JavaScript): a step with no spaces, which Japanese steps
    // are, parsed as a statement and got a ";". `.prettierrc` turns that off for the snapshots.
    it("keeps every flow step as it was written", () => {
        for (const article of listBlogArticles()) {
            for (const [, steps] of article.body.matchAll(/```flow\n([\s\S]*?)```/g)) {
                expect(steps, article.slug).not.toMatch(/;$/m);
            }
        }
    });

    it("draws a flow block as a list of steps, not as code", () => {
        const { container } = render(<BlogMarkdown markdown={"```flow\nOne\nTwo\n```"} />);
        expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
            "One",
            "Two",
        ]);
        expect(container.querySelector("pre, code")).toBeNull();
    });

    it("keeps an ordinary code block as code", () => {
        const { container } = render(<BlogMarkdown markdown={"```\nplain\n```"} />);
        expect(container.querySelector("pre code")).not.toBeNull();
    });

    it("gives every card on the index a picture or a diagram", () => {
        const { container } = render(
            <MemoryRouter>
                <BlogPage />
            </MemoryRouter>
        );
        const cards = container.querySelectorAll(".lp-postgrid .lp-post");
        expect(cards.length).toBe(listBlogArticlesFor("en").length);
        for (const card of cards) expect(card.querySelector(".lp-post__cover")).not.toBeNull();
    });
});
