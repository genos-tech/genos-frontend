import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";

import { formatBlogDate, getBlogArticle, listBlogArticles } from "./blog/blog";
import { BlogMarkdown } from "./blog/BlogMarkdown";
import { BLOG_COPY } from "./copy/blog";
import { DEMO_URL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { articleLangOf } from "./seo/head";
import { articleMeta, BLOG_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/blog/:slug` — one LP blog article, in English or Japanese. The words around the post follow
 * the post's language, not the header's toggle.
 */
export default function BlogArticlePage() {
    const { slug = "" } = useParams<{ slug: string }>();
    const article = getBlogArticle(slug);
    // Before the early return below: a hook cannot be skipped. An unknown slug
    // redirects to /blog, so until then it carries the blog index's meta, not a
    // made-up article.
    useDocumentMeta(
        article
            ? {
                  ...articleMeta(article),
                  ogTitle: article.title,
                  path: `/blog/${article.slug}`,
                  type: "article",
                  publishedTime: article.publishedAt,
                  article: articleLangOf(article),
              }
            : { ...BLOG_META.en, path: "/blog" }
    );

    if (!article) {
        return <Navigate to="/blog" replace />;
    }

    const others = listBlogArticles()
        .filter((a) => a.slug !== article.slug && a.language === article.language)
        .slice(0, 3);
    const copy = BLOG_COPY[article.language];
    // `?lang=ja` so the index opened from a Japanese post is the one that lists it.
    const indexPath = article.language === "ja" ? "/blog?lang=ja" : "/blog";
    // The demo opens in the post's language even before the header toggle has been used.
    const demoHref = (href: string) =>
        article.language === "ja" && !href.includes("lang=")
            ? `${href}${href.includes("?") ? "&" : "?"}lang=ja`
            : href;

    return (
        <LpShell active="blog">
            {({ appHref }) => (
                <div lang={article.language}>
                    <article>
                        <header className="lp-pagehead">
                            <div className="lp-container lp-container--narrow lp-stack-m">
                                <Link className="lp-link" to={indexPath}>
                                    <ArrowLeft size={16} aria-hidden />
                                    {copy.back}
                                </Link>
                                <p className="lp-kicker">{article.category}</p>
                                <h1 className="lp-title">{article.title}</h1>
                                <p className="lp-lead">{article.excerpt}</p>
                                <p className="lp-small">
                                    <time dateTime={article.publishedAt}>
                                        {formatBlogDate(article.publishedAt, article.language)}
                                    </time>
                                    <span className="lp-sep" aria-hidden>
                                        ·
                                    </span>
                                    Kentaro Kamiya
                                </p>
                            </div>
                        </header>
                        <div className="lp-container lp-container--narrow">
                            <BlogMarkdown markdown={article.body} />
                        </div>
                    </article>

                    <div className="lp-container lp-container--narrow lp-pagebody lp-pagebody--after">
                        <div className="lp-pagesection">
                            <div className="lp-cta">
                                <div className="lp-stack-s">
                                    <h2 className="lp-h3">{copy.tryHeading}</h2>
                                    <p className="lp-body">{copy.tryBody}</p>
                                </div>
                                <a
                                    className="lp-btn lp-btn--primary"
                                    data-cta="blog_article_try_demo"
                                    href={demoHref(appHref(DEMO_URL))}
                                    rel="noreferrer"
                                    target="_blank"
                                >
                                    {copy.tryButton}
                                    <ArrowRight size={16} aria-hidden />
                                </a>
                            </div>
                        </div>

                        {others.length > 0 && (
                            <section className="lp-pagesection lp-stack-m">
                                <h2 className="lp-h3">{copy.more}</h2>
                                <div className="lp-posts">
                                    {others.map((other) => (
                                        <Link
                                            key={other.slug}
                                            className="lp-post"
                                            to={`/blog/${other.slug}`}
                                        >
                                            <div className="lp-post__meta">
                                                <span>{other.category}</span>
                                            </div>
                                            <div className="lp-post__title">{other.title}</div>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                </div>
            )}
        </LpShell>
    );
}
