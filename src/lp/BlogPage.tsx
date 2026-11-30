import { useMemo } from "react";
import { Link } from "react-router-dom";

import { formatBlogDate, listBlogArticlesFor, type BlogArticle } from "./blog/blog";
import { pictureSize } from "./blog/pictureSize";
import { BLOG_COPY, BLOG_HEADING } from "./copy/blog";
import { Flow } from "./guides/Flow";
import { LpShell } from "./kit/LpShell";
import type { Lang } from "./lpLang";
import { BLOG_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

function Cover({ article }: { article: BlogArticle }) {
    if (article.cover) {
        // Decoration: the card's title says what it is.
        return (
            <img
                alt=""
                className="lp-post__cover"
                decoding="async"
                loading="lazy"
                src={article.cover}
                {...pictureSize(article.cover)}
            />
        );
    }
    return (
        <div className="lp-post__cover lp-post__cover--flow" aria-hidden>
            <Flow steps={article.coverFlow ?? []} />
        </div>
    );
}

function BlogIndex({ lang }: { lang: Lang }) {
    useDocumentMeta({ ...BLOG_META[lang], lang });
    const articles = useMemo(() => listBlogArticlesFor(lang), [lang]);
    const copy = BLOG_COPY[lang];

    return (
        <>
            <header className="lp-pagehead">
                <div className="lp-container lp-stack-m">
                    <p className="lp-kicker">{copy.kicker}</p>
                    <h1 className="lp-title">{BLOG_HEADING[lang]}</h1>
                    <p className="lp-lead">{copy.lead}</p>
                </div>
            </header>

            <div className="lp-container lp-pagebody">
                <div className="lp-postgrid">
                    {articles.map((article) => (
                        <Link
                            key={article.slug}
                            className="lp-post"
                            lang={article.language}
                            to={`/blog/${article.slug}`}
                        >
                            <Cover article={article} />
                            <div className="lp-post__meta">
                                <span>{article.category}</span>
                                <time dateTime={article.publishedAt}>
                                    {formatBlogDate(article.publishedAt, article.language)}
                                </time>
                            </div>
                            <h2 className="lp-post__title">{article.title}</h2>
                            <p className="lp-post__excerpt">{article.excerpt}</p>
                        </Link>
                    ))}
                </div>
            </div>
        </>
    );
}

/**
 * `/blog` — a grid of pictures, one per post (MIP-2416). Posts are generated snapshots of
 * genos-docs/marketing/blog; append via articles.json + `npm run blog:sync`. The Japanese view
 * (`?lang=ja` or the toggle) lists the Japanese posts first.
 */
export default function BlogPage() {
    return <LpShell active="blog">{({ lang }) => <BlogIndex lang={lang} />}</LpShell>;
}
