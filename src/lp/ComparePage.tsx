import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { CHECKED_ON, COMPARE_COPY, SOURCES, type CompareCopy } from "./copy/compare";
import { LpShell } from "./kit/LpShell";
import type { Lang } from "./lpLang";
import { COMPARE_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/compare`: Genos next to Slack, Notion and Jira (MIP-1254). One page, framed as working
 * alongside those tools through Claude and their own connectors, never as an alternative.
 * Public and auth-free, like /migrate.
 *
 * Copy is in `copy/compare.ts`. Inline markup: **bold**, [label](/path) or [label](https://...).
 * The `TODO(copy)` markers are for Ken's review and are never shown to a visitor.
 */

const TOKEN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/;

const stripTodo = (text: string): string => text.replace(/\s*TODO\(copy\):[^\n]*$/u, "");

function Inline({ text }: { text: string }): ReactNode {
    return (
        <>
            {stripTodo(text)
                .split(TOKEN)
                .map((part, i) => {
                    if (part === "") return null;
                    if (part.startsWith("**") && part.endsWith("**")) {
                        return <b key={i}>{part.slice(2, -2)}</b>;
                    }
                    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
                    if (link) {
                        const [, label, href] = link;
                        return href.startsWith("/") ? (
                            <Link key={i} to={href}>
                                {label}
                            </Link>
                        ) : (
                            <a key={i} href={href} rel="noopener noreferrer" target="_blank">
                                {label}
                            </a>
                        );
                    }
                    return <Fragment key={i}>{part}</Fragment>;
                })}
        </>
    );
}

/** `2026-12-06` as the reader's language writes a date. */
const formatDate = (iso: string, lang: Lang): string =>
    new Intl.DateTimeFormat(lang === "ja" ? "ja-JP" : "en-GB", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));

function CompareBody({ lang }: { lang: Lang }) {
    const c: CompareCopy = COMPARE_COPY[lang];
    useDocumentMeta({ ...COMPARE_META[lang], lang });

    return (
        <>
            <header className="lp-pagehead">
                <div className="lp-container lp-container--narrow lp-stack-s">
                    <h1 className="lp-title">{c.title}</h1>
                    <p className="lp-body">
                        <Inline text={c.lead} />
                    </p>
                </div>
            </header>

            <section className="lp-section" id="together">
                <div className="lp-container lp-stack-l">
                    <div className="lp-head">
                        <h2 className="lp-h2">{c.flowHeading}</h2>
                        <p className="lp-lead">{c.flowLead}</p>
                    </div>
                    <ol className="lp-steps">
                        {c.flowSteps.map((step, index) => (
                            <li key={step.title} className="lp-steps__item">
                                <span className="lp-steps__n lp-num" aria-hidden>
                                    {index + 1}
                                </span>
                                <span>{step.title}</span>
                                <span className="lp-small" style={{ fontWeight: 400 }}>
                                    {step.body}
                                </span>
                            </li>
                        ))}
                    </ol>
                    <p className="lp-small">{c.flowNote}</p>
                </div>
            </section>

            <section className="lp-section lp-section--subtle" id="tools">
                <div className="lp-container lp-stack-l">
                    <div className="lp-head">
                        <h2 className="lp-h2">{c.toolsHeading}</h2>
                        <p className="lp-lead">{c.toolsLead}</p>
                    </div>
                    <div className="lp-grid lp-grid--3">
                        {c.tools.map((tool) => (
                            <article key={tool.id} className="lp-item" id={tool.id}>
                                <h3 className="lp-h3">{tool.name}</h3>
                                <dl className="lp-compare__facts">
                                    <dt>{c.labels.builtFor}</dt>
                                    <dd>{tool.builtFor}</dd>
                                    <dt>{c.labels.withClaude}</dt>
                                    <dd>{tool.withClaude}</dd>
                                    <dt>{c.labels.genosNext}</dt>
                                    <dd>{tool.genosNext}</dd>
                                </dl>
                                {tool.note ? <p className="lp-small">{tool.note}</p> : null}
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            <div className="lp-container lp-container--narrow lp-pagebody lp-pagebody--after">
                <article className="lp-prose">
                    <section id="genos">
                        <h2>{c.genosHeading}</h2>
                        <ul>
                            {c.genosItems.map((s) => (
                                <li key={s}>
                                    <Inline text={s} />
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section id="stay">
                        <h2>{c.stayHeading}</h2>
                        <ul>
                            {c.stayItems.map((s) => (
                                <li key={s}>
                                    <Inline text={s} />
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section id="limits">
                        <h2>{c.limitsHeading}</h2>
                        <ul>
                            {c.limits.map((s) => (
                                <li key={s}>
                                    <Inline text={s} />
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section id="sources">
                        <h2>{c.sourcesHeading}</h2>
                        <p>
                            <Inline
                                text={c.sourcesLead.replace(
                                    "{date}",
                                    formatDate(CHECKED_ON, lang)
                                )}
                            />
                        </p>
                        <ul>
                            {SOURCES.map((s) => (
                                <li key={s.href}>
                                    <a href={s.href} rel="noopener noreferrer" target="_blank">
                                        {s.label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section>
                        <h2>{c.nextHeading}</h2>
                        <ul>
                            {c.nextLinks.map((l) => (
                                <li key={l.to}>
                                    <Link to={l.to}>{l.label}</Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                </article>
            </div>
        </>
    );
}

export default function ComparePage() {
    return <LpShell active={null}>{({ lang }) => <CompareBody lang={lang} />}</LpShell>;
}
