import { ArrowRight, Plus } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { HOME_COPY, type HomeCopy, type PillarKey } from "./copy/home";
import { Clip } from "./kit/Clip";
import { HERO_FILM, ONE_JOB_FILM, type ClipName } from "./kit/clips";
import { DEMO_URL, SIGNUP_URL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { Shot, type ShotVariants } from "./kit/Shot";
import { SHOT_ALT } from "./kit/shotAlts";
import type { ShotName } from "./kit/shots";
import { pathInLang, type Lang } from "./lpLang";
import { isJaPageAddress } from "./seo/routes";
import { useDocumentMeta } from "./useDocumentMeta";
import { useOfferLine } from "./useOfferLine";

/**
 * /home, rebuilt for MIP-1232; one message since MIP-4208: "Your work organizes itself".
 *
 * Hero (with the main film of MIP-4202), how it works in three steps, one job followed in a film
 * of its own, the three pillars with a picture each, "Don't leave your work in AI's memory alone",
 * the same record with a team (MIP-1738), one line to the Features page, the FAQ, who it is made
 * for, and the closing buttons. The main button
 * goes to sign-up; the first steps after it open by themselves (MIP-4187).
 *
 * Every picture is a real screenshot of the demo workspace (`kit/Shot`) or a short film of the
 * real app and the real Claude (`kit/Clip`, MIP-3219), so the page shows what "Try the demo" opens.
 * The first paint is always a still picture: nothing above the fold waits for a film.
 */

/** Where "See how to connect" goes: the quick start, which also says the plan it needs. */
const CONNECT_PATH = "/docs/quick-start";

/** Blocks that moved to the Features page (MIP-4208). An old link to one still lands on it. */
const MOVED_ANCHORS = ["#decision", "#workspace", "#ask", "#mcp", "#secretary", "#trust"];

function Hero({
    t,
    lang,
    offer,
    appHref,
}: {
    t: HomeCopy;
    lang: Lang;
    /** The free month and the price after it, while the offer is on (`useOfferLine`). */
    offer: string | null;
    appHref: (u: string) => string;
}) {
    return (
        <section className="lp-hero lp-hero--record">
            <div className="lp-container lp-hero__grid">
                <div className="lp-hero__copy lp-stack-m">
                    <h1 className="lp-display">{t.hero.title}</h1>
                    <p className="lp-lead">{t.hero.sub}</p>
                    <div className="lp-actions" style={{ paddingTop: 8 }}>
                        <a
                            className="lp-btn lp-btn--primary"
                            data-cta="hero_signup"
                            href={appHref(SIGNUP_URL)}
                        >
                            {t.hero.primary}
                            <ArrowRight size={16} aria-hidden />
                        </a>
                        <a
                            className="lp-btn lp-btn--secondary"
                            data-cta="hero_try_demo"
                            href={appHref(DEMO_URL)}
                        >
                            {t.hero.secondary}
                        </a>
                    </div>
                    <div>
                        <p className="lp-small">
                            {offer
                                ? `${offer}${lang === "ja" ? "" : " "}${t.hero.planned}`
                                : t.hero.note}
                        </p>
                        <p className="lp-small">{t.hero.tested}</p>
                    </div>
                </div>

                {/* The main film (MIP-4202): a short loop plays here without sound, and the whole
                    film, with music, opens on a click. The still is the first paint. */}
                <div className="lp-hero__panel">
                    <Clip
                        film={HERO_FILM}
                        lang={lang}
                        name="hero-loop"
                        sizes="(max-width: 980px) 100vw, 640px"
                        priority
                    />
                </div>
            </div>
        </section>
    );
}

function HowItWorks({ t }: { t: HomeCopy }) {
    return (
        <section className="lp-section" id="how">
            <div className="lp-container lp-stack-l">
                <div className="lp-head">
                    <p className="lp-kicker">{t.how.kicker}</p>
                    <h2 className="lp-h2">{t.how.title}</h2>
                </div>
                <ol className="lp-how">
                    {t.how.steps.map((step, index) => (
                        <li key={step.title} className="lp-how__step">
                            <div className="lp-how__head">
                                <span className="lp-how__n lp-num">{index + 1}</span>
                            </div>
                            <h3 className="lp-h3">{step.title}</h3>
                            <p className="lp-body">{step.body}</p>
                        </li>
                    ))}
                </ol>
                <p className="lp-small">
                    {t.how.plan}{" "}
                    <Link className="lp-link" to={CONNECT_PATH}>
                        {t.how.link}
                        <ArrowRight size={16} aria-hidden />
                    </Link>
                </p>
            </div>
        </section>
    );
}

/** Half the content width, and all of it once the row stacks. */
const HALF = "(max-width: 980px) 100vw, 640px";

/** The film "One job, from start to finish": its start loops here, the button plays all of it. */
function OneJob({ t, lang }: { t: HomeCopy; lang: Lang }) {
    return (
        <section className="lp-section" id="one-job" style={{ paddingTop: 0 }}>
            <div className="lp-container lp-split">
                <h2 className="lp-h2">{t.oneJob.title}</h2>
                <Clip film={ONE_JOB_FILM} lang={lang} name="one-job" sizes={HALF} toolsBelow />
            </div>
        </section>
    );
}

/** The picture beside each pillar. The second is the Inbox's "Agent work" tab. */
const PILLAR_PICTURE: Record<
    PillarKey,
    { clip: ClipName } | { shot: ShotName; variants?: ShotVariants }
> = {
    less: { clip: "claude-records" },
    status: {
        shot: "agent-work",
        variants: {
            dark: "agent-work-dark",
            narrow: "agent-work-phone",
            narrowDark: "agent-work-phone-dark",
        },
    },
    why: { clip: "next-session" },
};

function Pillars({ t, lang }: { t: HomeCopy; lang: Lang }) {
    return (
        <section className="lp-section lp-section--subtle" id="idea">
            <div className="lp-container lp-pillars">
                {t.pillars.map((pillar) => {
                    const picture = PILLAR_PICTURE[pillar.key];
                    return (
                        <div key={pillar.key} className="lp-split">
                            <div className="lp-head">
                                <h2 className="lp-h2">{pillar.title}</h2>
                                <p className="lp-lead">{pillar.body}</p>
                            </div>
                            {"clip" in picture ? (
                                <Clip lang={lang} name={picture.clip} sizes={HALF} />
                            ) : (
                                <Shot
                                    alt={SHOT_ALT[lang][picture.shot]}
                                    lang={lang}
                                    name={picture.shot}
                                    sizes={HALF}
                                    variants={picture.variants}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

/** What Genos keeps, and what the reader may do with it. */
function AgentRecord({ t }: { t: HomeCopy }) {
    return (
        <section className="lp-section" id="record">
            <div className="lp-container lp-stack-l">
                <h2 className="lp-h2">{t.record.title}</h2>
                <ul className="lp-tiles">
                    {t.record.points.map((point) => (
                        <li key={point.lead} className="lp-tile">
                            <h3 className="lp-tile__title">{point.lead}</h3>
                            <p className="lp-body">{point.text}</p>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

/** The same record with a team: who else can read it, and what stays private. */
function WithTeam({ t, lang }: { t: HomeCopy; lang: Lang }) {
    return (
        <section className="lp-section lp-section--tight" id="team">
            <div className="lp-container lp-split">
                <div className="lp-head">
                    <h2 className="lp-h2">{t.team.title}</h2>
                    <p className="lp-lead">{t.team.body}</p>
                </div>
                <Clip lang={lang} name="teammate-finds" />
            </div>
            <div className="lp-container lp-team-more">
                <Clip lang={lang} name="two-agents" />
            </div>
        </section>
    );
}

/** The rest of Genos in one line. */
function AlsoInside({ t }: { t: HomeCopy }) {
    return (
        <section className="lp-section lp-section--tight" id="also">
            <div className="lp-container">
                <p className="lp-lead">
                    {t.also.text}{" "}
                    <Link className="lp-link" to="/features-guide">
                        {t.also.link}
                        <ArrowRight size={16} aria-hidden />
                    </Link>
                </p>
            </div>
        </section>
    );
}

function Questions({ t, lang, offer }: { t: HomeCopy; lang: Lang; offer: string | null }) {
    return (
        <section className="lp-section" id="questions">
            <div className="lp-container lp-split" style={{ alignItems: "start" }}>
                <h2 className="lp-h2">{t.questions.title}</h2>
                <div className="lp-stack-m">
                    <div className="lp-faq">
                        {t.questions.items.map((item) => (
                            <details key={item.q}>
                                <summary>
                                    {item.q}
                                    <Plus size={18} aria-hidden />
                                </summary>
                                {item.cost ? (
                                    <div>
                                        {offer && `${offer}${lang === "ja" ? "" : " "}`}
                                        {item.a}{" "}
                                        <Link className="lp-link" to="/plans">
                                            {t.questions.plans}
                                        </Link>
                                    </div>
                                ) : (
                                    <div>{item.a}</div>
                                )}
                            </details>
                        ))}
                    </div>
                    <p className="lp-small" id="works">
                        {t.integrations.label}:{" "}
                        {t.integrations.items.map((item, index) => (
                            <span key={item}>
                                {index > 0 && " · "}
                                <strong translate="no">{item}</strong>
                            </span>
                        ))}
                    </p>
                </div>
            </div>
        </section>
    );
}

function Audiences({ t }: { t: HomeCopy }) {
    return (
        <section className="lp-section" id="for">
            <div className="lp-container lp-split" style={{ alignItems: "start" }}>
                <h2 className="lp-h2">{t.audiences.title}</h2>
                <div className="lp-rows">
                    {t.audiences.items.map((item) => (
                        <Link key={item.to} className="lp-row" to={item.to}>
                            <span>
                                <span className="lp-h3" style={{ display: "block" }}>
                                    {item.title}
                                </span>
                                <span className="lp-body">{item.body}</span>
                            </span>
                            <ArrowRight className="lp-row__arrow" size={18} aria-hidden />
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
}

function ClosingCta({ t, appHref }: { t: HomeCopy; appHref: (u: string) => string }) {
    return (
        <section className="lp-section lp-section--flush" style={{ paddingTop: 0 }}>
            <div className="lp-container">
                <div className="lp-cta">
                    <div className="lp-stack-s">
                        <h2 className="lp-h2">{t.cta.title}</h2>
                        <p className="lp-body">{t.cta.body}</p>
                    </div>
                    <div className="lp-actions">
                        <a
                            className="lp-btn lp-btn--primary"
                            data-cta="closing_signup"
                            href={appHref(SIGNUP_URL)}
                        >
                            {t.cta.primary}
                            <ArrowRight size={16} aria-hidden />
                        </a>
                        <a
                            className="lp-btn lp-btn--secondary"
                            data-cta="closing_try_demo"
                            href={appHref(DEMO_URL)}
                        >
                            {t.cta.secondary}
                        </a>
                    </div>
                </div>
            </div>
        </section>
    );
}

function HomeBody({ lang, appHref }: { lang: Lang; appHref: (u: string) => string }) {
    const t = HOME_COPY[lang];
    const { hash, search } = useLocation();
    const offer = useOfferLine(lang);
    useDocumentMeta({
        title: t.meta.title,
        description: t.meta.description,
        ogTitle: t.meta.title,
        ogDescription: t.meta.description,
    });
    if (MOVED_ANCHORS.includes(hash)) {
        // An old Japanese address (`/ja/home#mcp`) stays Japanese: its own path says so.
        const fromJa = isJaPageAddress(window.location.pathname);
        const page = fromJa ? pathInLang("/features-guide", "ja") : "/features-guide";
        return <Navigate to={`${page}${search}${hash}`} replace />;
    }
    return (
        <>
            <Hero appHref={appHref} lang={lang} offer={offer} t={t} />
            <HowItWorks t={t} />
            <OneJob lang={lang} t={t} />
            <Pillars lang={lang} t={t} />
            <AgentRecord t={t} />
            <WithTeam lang={lang} t={t} />
            <AlsoInside t={t} />
            <Questions lang={lang} offer={offer} t={t} />
            <Audiences t={t} />
            <ClosingCta appHref={appHref} t={t} />
        </>
    );
}

export default function GenosLandingPage() {
    return (
        <LpShell active="home">
            {({ lang, appHref }) => <HomeBody appHref={appHref} lang={lang} />}
        </LpShell>
    );
}
