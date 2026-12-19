import { useState } from "react";
import {
    ArrowRight,
    Check,
    Copy,
    Download,
    ExternalLink,
    FileText,
    Link2,
    Mail,
    MessageSquare,
    MessagesSquare,
    ShieldCheck,
    SquareCheck,
    TextSearch,
    User,
    X,
} from "lucide-react";
import { Link } from "react-router-dom";

import { ABOUT_COPY, type AboutCopy, type AboutNode, type AboutPrinciple } from "./copy/about";
import { CONTACT_EMAIL, FOUNDER_URL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { SHOT_ALT } from "./kit/shotAlts";
import { shotRect } from "./kit/shots";
import type { Lang } from "./lpLang";
import { ABOUT_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/about` (MIP-1258): who builds Genos, why, and how to reach a person, plus the press and brand
 * section at `/about#press` (MIP-1264). The wording is a draft for Ken (see `copy/about.ts`); the
 * founder's photo, name and bio are visible placeholders until Ken supplies them.
 */

const NODE_ICON: Record<AboutNode["kind"], typeof FileText> = {
    chat: MessageSquare,
    note: FileText,
    task: SquareCheck,
};

const PRINCIPLE_ICON: Record<AboutPrinciple["id"], typeof FileText> = {
    connected: Link2,
    sources: TextSearch,
    approval: ShieldCheck,
};

const LOGOS = [
    {
        key: "logoLight",
        href: "/genos-logo-with-name.png",
        file: "genos-logo-light-background.png",
        tone: "light",
        width: 621,
        height: 181,
    },
    {
        key: "logoDark",
        href: "/press/genos-logo-with-name-dark.png",
        file: "genos-logo-dark-background.png",
        tone: "dark",
        width: 621,
        height: 181,
    },
    {
        key: "logoMark",
        href: "/icons/icon-512.png",
        file: "genos-mark.png",
        tone: "light",
        width: 512,
        height: 512,
    },
] as const;

/** The same three objects twice: scattered with nothing between them, then joined in order. */
function Paths({ c }: { c: AboutCopy }) {
    const chain = (linked: boolean) => (
        <ol className={linked ? "lp-path lp-path--linked" : "lp-path lp-path--apart"}>
            {c.nodes.map((node) => {
                const Icon = NODE_ICON[node.kind];
                return (
                    <li key={node.kind} className="lp-path__node">
                        <span className="lp-path__icon">
                            <Icon size={18} aria-hidden />
                        </span>
                        <span>
                            <b>{node.name}</b>
                            {linked && <span className="lp-small">{node.state}</span>}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
    return (
        <div className="lp-paths">
            {[false, true].map((linked) => (
                <figure key={String(linked)} className="lp-paths__side">
                    <h3 className="lp-h3">{linked ? c.linkedTitle : c.apartTitle}</h3>
                    {chain(linked)}
                    <figcaption className="lp-small">
                        {linked ? c.linkedText : c.apartText}
                    </figcaption>
                </figure>
            ))}
        </div>
    );
}

function CopyBlock({
    label,
    paragraphs,
    c,
}: {
    label: string;
    paragraphs: string[];
    c: AboutCopy;
}) {
    const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(paragraphs.join("\n\n"));
            setState("copied");
        } catch {
            setState("failed");
        }
    };
    return (
        <div className="lp-panel">
            <div className="lp-panel__head">
                <h4 className="lp-h3">{label}</h4>
                <button
                    aria-label={`${state === "copied" ? c.press.copied : c.press.copy}: ${label}`}
                    className="lp-btn lp-btn--secondary lp-btn--sm lp-about__copy"
                    type="button"
                    onClick={copy}
                >
                    {state === "copied" ? (
                        <Check size={14} aria-hidden />
                    ) : (
                        <Copy size={14} aria-hidden />
                    )}
                    {state === "copied" ? c.press.copied : c.press.copy}
                </button>
            </div>
            {paragraphs.map((text) => (
                <p key={text} className="lp-small">
                    {text}
                </p>
            ))}
            <p className="lp-small" role="status">
                {state === "failed" ? c.press.copyFailed : ""}
                <span className="sr-only">{state === "copied" ? c.press.copied : ""}</span>
            </p>
        </div>
    );
}

function Press({ c, lang }: { c: AboutCopy; lang: Lang }) {
    const p = c.press;
    const alt = SHOT_ALT[lang];
    return (
        <section className="lp-section lp-section--subtle" id="press">
            <div className="lp-container lp-stack-l">
                <div className="lp-head">
                    <h2 className="lp-h2">{p.title}</h2>
                    <p className="lp-lead">{p.sub}</p>
                </div>

                <div className="lp-stack-m">
                    <h3 className="lp-h3">{p.logos}</h3>
                    <ul className="lp-logos">
                        {LOGOS.map((logo) => (
                            <li key={logo.key} className="lp-logos__item">
                                <span className={`lp-logos__tile lp-logos__tile--${logo.tone}`}>
                                    <img
                                        alt={`Genos, ${p[logo.key]}`}
                                        decoding="async"
                                        height={logo.height}
                                        loading="lazy"
                                        src={logo.href}
                                        width={logo.width}
                                    />
                                </span>
                                <span className="lp-logos__row">
                                    <span className="lp-small">{p[logo.key]}</span>
                                    <a
                                        aria-label={`${p.download}: ${p[logo.key]}`}
                                        className="lp-btn lp-btn--secondary lp-btn--sm"
                                        download={logo.file}
                                        href={logo.href}
                                    >
                                        <Download size={14} aria-hidden />
                                        {p.download}
                                    </a>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <h4 className="lp-label">{p.rules}</h4>
                    <ul className="lp-rules">
                        {p.ruleItems.map((rule) => (
                            <li
                                key={rule.text}
                                className={rule.ok ? "lp-rules__ok" : "lp-rules__no"}
                            >
                                {rule.ok ? (
                                    <Check size={16} aria-hidden />
                                ) : (
                                    <X size={16} aria-hidden />
                                )}
                                {rule.text}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="lp-stack-m">
                    <h3 className="lp-h3">{p.shots}</h3>
                    <ul className="lp-thumbs">
                        {p.shotItems.map(({ name, label }) => {
                            const shot = shotRect(name, lang);
                            const base = `/lp/shots/${lang}/${name}`;
                            return (
                                <li key={name}>
                                    <a
                                        className="lp-thumbs__link"
                                        download={`genos-${name}-${lang}.webp`}
                                        href={`${base}@2x.webp`}
                                    >
                                        <img
                                            alt={alt[name]}
                                            decoding="async"
                                            height={shot.height}
                                            loading="lazy"
                                            src={`${base}.webp`}
                                            width={shot.width}
                                        />
                                        <span className="lp-thumbs__label">
                                            {label}
                                            <Download size={14} aria-hidden />
                                        </span>
                                    </a>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="lp-small">{p.shotsNote}</p>
                </div>

                <div className="lp-stack-m">
                    <h3 className="lp-h3">{p.about}</h3>
                    <div className="lp-about__texts">
                        <CopyBlock
                            key={`${lang}-short`}
                            c={c}
                            label={p.short}
                            paragraphs={[p.shortText]}
                        />
                        <CopyBlock
                            key={`${lang}-long`}
                            c={c}
                            label={p.long}
                            paragraphs={p.longText}
                        />
                    </div>
                </div>

                <div className="lp-actions">
                    <Link className="lp-btn lp-btn--primary" to="/contact?topic=press">
                        {p.contact}
                    </Link>
                    <a className="lp-btn lp-btn--secondary" href="#who">
                        <User size={16} aria-hidden />
                        {p.bio}
                    </a>
                </div>
            </div>
        </section>
    );
}

function AboutBody({ lang }: { lang: Lang }) {
    const c = ABOUT_COPY[lang];
    useDocumentMeta({ ...ABOUT_META[lang], lang });

    return (
        <>
            <header className="lp-pagehead">
                <div className="lp-container lp-stack-s">
                    <h1 className="lp-title">{c.title}</h1>
                    <p className="lp-lead">{c.lead}</p>
                </div>
            </header>

            <section className="lp-section" id="why">
                <div className="lp-container lp-stack-l">
                    <div className="lp-head">
                        <h2 className="lp-h2">{c.whyTitle}</h2>
                        <p className="lp-lead">{c.whySub}</p>
                    </div>
                    <Paths c={c} />
                    <p className="lp-about__beside">
                        <span>{c.besideText}</span>
                        <Link className="lp-link" to="/compare">
                            {c.besideLink}
                            <ArrowRight size={14} aria-hidden />
                        </Link>
                    </p>
                </div>
            </section>

            <section className="lp-section lp-section--subtle" id="principles">
                <div className="lp-container lp-stack-l">
                    <h2 className="lp-h2">{c.principlesTitle}</h2>
                    <ul className="lp-principles">
                        {c.principles.map((principle) => {
                            const Icon = PRINCIPLE_ICON[principle.id];
                            return (
                                <li key={principle.id} className="lp-principles__item">
                                    <Icon size={28} strokeWidth={1.5} aria-hidden />
                                    <h3 className="lp-h3">{principle.title}</h3>
                                    <p className="lp-body">{principle.text}</p>
                                    {principle.id === "approval" && (
                                        <p className="lp-small">{c.approvalScope}</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </section>

            <section className="lp-section" id="who">
                <div className="lp-container lp-who">
                    <div className="lp-stack-m">
                        <h2 className="lp-h2">{c.whoTitle}</h2>
                        <p className="lp-lead">{c.whoSub}</p>
                        <div className="lp-who__card">
                            <div className="lp-who__photo lp-placeholder" data-placeholder="photo">
                                <User size={32} strokeWidth={1.5} aria-hidden />
                                <span>{c.photoPlaceholder}</span>
                            </div>
                            <div className="lp-stack-s">
                                <p className="lp-placeholder" data-placeholder="name">
                                    {c.placeholder}: {c.namePlaceholder}
                                </p>
                                <p className="lp-placeholder" data-placeholder="bio">
                                    {c.placeholder}: {c.bioPlaceholder}
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="lp-stack-m">
                        <h2 className="lp-h3">{c.reachTitle}</h2>
                        <ul className="lp-reach">
                            <li>
                                <a href={`mailto:${CONTACT_EMAIL}`}>
                                    <Mail size={20} aria-hidden />
                                    <span>
                                        <b>{c.emailLabel}</b>
                                        <span className="lp-small" translate="no">
                                            {CONTACT_EMAIL}
                                        </span>
                                    </span>
                                </a>
                            </li>
                            <li>
                                <Link to="/contact">
                                    <MessagesSquare size={20} aria-hidden />
                                    <span>
                                        <b>{c.formLabel}</b>
                                        <span className="lp-small">{c.formValue}</span>
                                    </span>
                                </Link>
                            </li>
                            <li>
                                <a href={FOUNDER_URL} rel="noopener noreferrer" target="_blank">
                                    <ExternalLink size={20} aria-hidden />
                                    <span>
                                        <b>{c.linkedinLabel}</b>
                                        <span className="lp-small">{c.linkedinValue}</span>
                                    </span>
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>
            </section>

            <Press c={c} lang={lang} />
        </>
    );
}

export default function AboutPage() {
    return <LpShell active={null}>{({ lang }) => <AboutBody lang={lang} />}</LpShell>;
}
