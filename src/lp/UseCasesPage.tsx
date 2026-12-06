import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import { USE_CASES_COPY } from "./copy/useCases";
import { DEMO_URL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { Shot } from "./kit/Shot";
import { SHOT_ALT } from "./kit/shotAlts";
import type { Lang } from "./lpLang";
import { SEGMENTS } from "./segments";
import { USE_CASES_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/use-cases` (MIP-1255): four weekly routines (research lab, product team, agency, student), each
 * with a real screenshot of the demo workspace. Draft: the wording is Ken's to approve in his batch
 * read (see `copy/useCases.ts`). Reuses the audience pages' layout classes; nothing new in the CSS.
 */
function UseCasesBody({ lang, appHref }: { lang: Lang; appHref: (url: string) => string }) {
    const c = USE_CASES_COPY[lang];
    const alt = SHOT_ALT[lang];
    useDocumentMeta({ ...USE_CASES_META[lang], lang });

    return (
        <>
            <header className="lp-pagehead">
                <div className="lp-container lp-container--narrow lp-stack-s">
                    <h1 className="lp-title">{c.title}</h1>
                    <p className="lp-body">{c.lead.replace(/\s*TODO\(copy\):[^\n]*$/u, "")}</p>
                    <p className="lp-small">{c.pictureNote}</p>
                </div>
            </header>

            {c.cases.map((useCase, index) => (
                <section
                    key={useCase.id}
                    className={index % 2 === 1 ? "lp-section lp-section--subtle" : "lp-section"}
                    id={useCase.id}
                >
                    <div className="lp-container lp-stack-l">
                        <div className="lp-head">
                            <p className="lp-kicker">{useCase.who}</p>
                            <h2 className="lp-h2">{useCase.title}</h2>
                            <p className="lp-lead">{useCase.intro}</p>
                        </div>
                        <ol className="lp-steps">
                            {useCase.steps.map((step, i) => (
                                <li key={step.when} className="lp-steps__item">
                                    <span className="lp-steps__n lp-num" aria-hidden>
                                        {i + 1}
                                    </span>
                                    <span>
                                        <b>{step.when}</b>
                                        <br />
                                        {step.text}
                                    </span>
                                </li>
                            ))}
                        </ol>
                        <div className="lp-stack-m" style={{ maxWidth: 920 }}>
                            {useCase.shots.map((shot) => (
                                <Shot
                                    key={shot.name}
                                    alt={alt[shot.name]}
                                    caption={shot.caption}
                                    lang={lang}
                                    name={shot.name}
                                    variants={
                                        shot.dark
                                            ? {
                                                  dark: shot.dark,
                                                  narrow:
                                                      shot.name === "record"
                                                          ? "record-phone"
                                                          : undefined,
                                                  narrowDark:
                                                      shot.name === "record"
                                                          ? "record-phone-dark"
                                                          : undefined,
                                              }
                                            : undefined
                                    }
                                />
                            ))}
                        </div>
                        <p>
                            <Link to={SEGMENTS[useCase.segment].route}>
                                {useCase.more}
                                <ArrowRight size={14} aria-hidden />
                            </Link>
                        </p>
                    </div>
                </section>
            ))}

            <section className="lp-section lp-section--flush" style={{ paddingTop: 0 }}>
                <div className="lp-container">
                    <div className="lp-cta">
                        <div className="lp-stack-s">
                            <h2 className="lp-h2">{c.ctaTitle}</h2>
                            <p className="lp-body">{c.ctaBody}</p>
                            <p className="lp-small">{c.approvalNote}</p>
                        </div>
                        <div className="lp-actions">
                            <a
                                className="lp-btn lp-btn--primary"
                                data-cta="use_cases_try_demo"
                                href={appHref(DEMO_URL)}
                            >
                                {c.ctaPrimary}
                                <ArrowRight size={16} aria-hidden />
                            </a>
                            <Link className="lp-btn lp-btn--secondary" to="/plans">
                                {c.ctaSecondary}
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}

export default function UseCasesPage() {
    return (
        <LpShell active={null}>
            {({ lang, appHref }) => <UseCasesBody appHref={appHref} lang={lang} />}
        </LpShell>
    );
}
