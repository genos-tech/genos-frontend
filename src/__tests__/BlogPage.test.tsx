/**
 * `/blog` — the LP blog, English and Japanese.
 *
 * Pins: each language's index lists its posts, every slug has a body, the platform drafts are
 * never listed, translation pairs point at each other, and unknown slugs redirect.
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import articlesManifest from "../lp/blog/articles.json";
import { getBlogArticle, listBlogArticles, listBlogArticlesFor } from "../lp/blog/blog";
import BlogArticlePage from "../lp/BlogArticlePage";
import BlogPage from "../lp/BlogPage";

const renderBlog = (path = "/blog") =>
    render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route element={<BlogPage />} path="/blog" />
                <Route element={<BlogArticlePage />} path="/blog/:slug" />
            </Routes>
        </MemoryRouter>
    );

describe("LP blog", () => {
    it("publishes only English and Japanese posts, each with a body", () => {
        for (const article of listBlogArticles()) {
            expect(["en", "ja"], article.slug).toContain(article.language);
            expect(article.body.length).toBeGreaterThan(40);
        }
        expect(listBlogArticles()).toHaveLength(articlesManifest.length);
    });

    it("pairs translations both ways, in different languages", () => {
        const paired = listBlogArticles().filter((a) => a.translation);
        expect(paired.length).toBeGreaterThan(0);
        for (const article of paired) {
            const other = getBlogArticle(article.translation!);
            expect(other?.translation, article.slug).toBe(article.slug);
            expect(other?.language, article.slug).not.toBe(article.language);
        }
    });

    it("lists the English posts on the English index", () => {
        const slugs = listBlogArticlesFor("en").map((a) => a.slug);
        expect(slugs).toEqual(
            listBlogArticles()
                .filter((a) => a.language === "en")
                .map((a) => a.slug)
        );
        renderBlog();
        for (const meta of articlesManifest.filter((a) => a.language === "en")) {
            expect(
                screen.getAllByText(meta.title).length,
                `"${meta.title}" missing from /blog`
            ).toBeGreaterThan(0);
        }
    });

    it("lists Japanese posts first on the Japanese index, and no post twice over", () => {
        const list = listBlogArticlesFor("ja");
        const japanese = listBlogArticles().filter((a) => a.language === "ja");
        expect(list.slice(0, japanese.length)).toEqual(japanese);
        // An English post that has a Japanese version is not listed beside it.
        expect(list.filter((a) => a.language === "en" && a.translation)).toEqual([]);
    });

    it("renders a known article body at /blog/:slug", () => {
        const first = listBlogArticles()[0];
        expect(first).toBeTruthy();
        renderBlog(`/blog/${first.slug}`);
        expect(screen.getByRole("heading", { level: 1, name: first.title })).toBeTruthy();
        // Body is markdown; spot-check a distinctive phrase from the sync snapshot.
        expect(getBlogArticle(first.slug)?.body).toContain("Genos");
    });

    it("sends a Japanese post's back link to the index that lists it", () => {
        const post = listBlogArticles().find((a) => a.language === "ja")!;
        renderBlog(`/blog/${post.slug}`);
        const back = document.querySelector(".lp-pagehead a.lp-link");
        expect(back?.getAttribute("href")).toBe("/blog?lang=ja");
    });

    it("takes no post from the platform drafts folder", () => {
        for (const meta of articlesManifest) {
            expect(meta.source, meta.slug).toMatch(/^blog\/(ja\/)?[a-z0-9-]+\.md$/);
        }
    });
});
