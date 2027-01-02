import {
    Fragment,
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent,
    type ReactNode,
} from "react";
import { Check, Copy } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { fetchPublicBillingPlans } from "../services/billingApi";
import { PLUGIN_COMMANDS } from "../utils/mcpConnect";
import {
    QUICK_START_COPY,
    QUICK_START_PREFERENCE,
    type QuickStartApp,
    type QuickStartCopy,
    type QuickStartStep,
} from "./copy/quickStart";
import { Flow } from "./guides/Flow";
import { GUIDE_SHOTS } from "./guides/guideShots";
import { Clip } from "./kit/Clip";
import type { ClipName } from "./kit/clips";
import { LpShell } from "./kit/LpShell";
import type { Lang } from "./lpLang";
import { QuickStartDiagram } from "./quickstart/QuickStartDiagram";
import { RULES_TEXT } from "./quickstart/rulesText";
import shotSizes from "./quickstart/shotSizes.json";
import { QUICK_START_META } from "./seo/pageMeta";
import { SUPPORT_MCP_ADDRESS } from "./supportLabels";
import { useDocumentMeta } from "./useDocumentMeta";
import { useOfferLine } from "./useOfferLine";

/**
 * `/docs/quick-start`: Genos with Claude, from the install to the first piece of work (MIP-2692).
 * "See how to connect" on the home page, Settings > Developer > Connect your AI, the manual's
 * Connecting topic and the in-app guide all point here. Public and auth-free, like /docs.
 *
 * The words are in `copy/quickStart.ts`. The pictures are real: terminal pictures come from a real
 * setup and a real first request (or the real Claude Code screen), Genos pictures from the app. They
 * live in `public/lp/quickstart`, with their sizes in `quickstart/shotSizes.json`.
 */

const SIZES = shotSizes as unknown as Record<string, [number, number]>;
const APPS: readonly QuickStartApp[] = ["claudeCode", "claude", "chatgpt"];
/** The whole of a tab's steps in one film, above them. */
const APP_CLIP: Partial<Record<QuickStartApp, ClipName>> = {
    claudeCode: "claude-connect",
    // The claude.ai film shows the by-address path, so it sits in that step (`kind: "clip"`), not here.
};
const CLIP_SIZES = "(max-width: 960px) 100vw, 912px";
const SECTIONS = ["connect", "setup", "work", "skills", "trouble"] as const;

const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/;

function Inline({ text }: { text: string }): ReactNode {
    return text.split(TOKEN).map((part, i) => {
        if (part === "") return null;
        if (part.startsWith("**")) return <b key={i}>{part.slice(2, -2)}</b>;
        if (part.startsWith("`")) {
            return (
                <code key={i} className="lp-code" translate="no">
                    {part.slice(1, -1)}
                </code>
            );
        }
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (!link) return <Fragment key={i}>{part}</Fragment>;
        return link[2].startsWith("/") ? (
            <Link key={i} className="lp-qs-link" to={link[2]}>
                {link[1]}
            </Link>
        ) : (
            <a key={i} className="lp-qs-link" href={link[2]}>
                {link[1]}
            </a>
        );
    });
}

/** Text to paste, with a copy button. Refused by the browser, it says so; the text stays selectable. */
function CopyText({
    text,
    label,
    name,
    c,
    plain = false,
}: {
    text: string;
    label?: string;
    /** What the Copy button is named after, when the label above it does not say it. */
    name?: string;
    c: QuickStartCopy["copy"];
    /** A sentence rather than a command. */
    plain?: boolean;
}) {
    const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
    const timer = useRef(0);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    const onCopy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setState("copied");
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setState("idle"), 1500);
        } catch {
            setState("failed");
        }
    };
    return (
        <div className="lp-qs-copy">
            {label && <p className="lp-label">{label}</p>}
            <div className="lp-qs-copy__row">
                <pre
                    className={plain ? "lp-qs-copy__plain" : undefined}
                    translate={plain ? undefined : "no"}
                >
                    {text}
                </pre>
                <button
                    aria-label={`${c.copy}: ${name ?? label ?? text}`}
                    className="lp-btn lp-btn--secondary lp-btn--sm"
                    type="button"
                    onClick={onCopy}
                >
                    {state === "copied" ? (
                        <Check size={14} aria-hidden />
                    ) : (
                        <Copy size={14} aria-hidden />
                    )}
                    {state === "copied" ? c.copied : c.copy}
                </button>
            </div>
            <p aria-live="polite" className="lp-small">
                {state === "failed" ? c.failed : ""}
            </p>
        </div>
    );
}

/** A picture that opens in full size (on a phone the words in it are small). */
function Picture({
    src,
    narrow,
    size,
    narrowSize,
    alt,
    open,
    className,
}: {
    src: string;
    narrow?: string;
    size: [number, number];
    narrowSize?: [number, number];
    alt: string;
    open: string;
    className?: string;
}) {
    return (
        <a
            aria-label={`${alt} ${open}`}
            className={["lp-qs-pic", className].filter(Boolean).join(" ")}
            href={src}
            rel="noreferrer"
            target="_blank"
        >
            <picture>
                {narrow && narrowSize && (
                    <source
                        height={narrowSize[1]}
                        media="(max-width: 640px)"
                        srcSet={narrow}
                        width={narrowSize[0]}
                    />
                )}
                <img
                    alt={alt}
                    decoding="async"
                    height={size[1]}
                    loading="lazy"
                    src={src}
                    width={size[0]}
                />
            </picture>
        </a>
    );
}

const termSrc = (name: string) => `/lp/quickstart/term/${name}.webp`;

/** A Claude Code screen: one picture for both modes, a narrower terminal on a phone. */
function Term({ name, alt, open }: { name: string; alt: string; open: string }) {
    return (
        <Picture
            alt={alt}
            className="lp-qs-pic--term"
            narrow={termSrc(`${name}-narrow`)}
            narrowSize={SIZES[`term/${name}-narrow`]}
            open={open}
            size={SIZES[`term/${name}`]}
            src={termSrc(name)}
        />
    );
}

/** A Genos screen, light and dark; CSS shows the one that fits the page. */
function GenosShot({
    name,
    alt,
    lang,
    open,
}: {
    name: string;
    alt: string;
    lang: Lang;
    open: string;
}) {
    const base = `/lp/quickstart/${lang}/${name}`;
    // Where the app has a phone layout of the same screen, a phone gets that one.
    const narrowSize = SIZES[`${name}-narrow`];
    const narrow = (dark: string) => (narrowSize ? `${base}-narrow${dark}.webp` : undefined);
    return (
        <div className="lp-shot--has-dark lp-qs-shot">
            <div className="lp-shot__light">
                <Picture
                    alt={alt}
                    narrow={narrow("")}
                    narrowSize={narrowSize}
                    open={open}
                    size={SIZES[name]}
                    src={`${base}.webp`}
                />
            </div>
            <div className="lp-shot__dark">
                <Picture
                    alt={alt}
                    narrow={narrow("-dark")}
                    narrowSize={narrowSize}
                    open={open}
                    size={SIZES[name]}
                    src={`${base}-dark.webp`}
                />
            </div>
        </div>
    );
}

function Show({
    item,
    c,
    lang,
}: {
    item: NonNullable<QuickStartStep["show"]>[number];
    c: QuickStartCopy;
    lang: Lang;
}) {
    switch (item.kind) {
        case "commands":
            return (
                <>
                    <CopyText
                        c={c.copy}
                        label={c.copy.commands}
                        name={PLUGIN_COMMANDS[0]}
                        text={PLUGIN_COMMANDS[0]}
                    />
                    <CopyText
                        c={c.copy}
                        label={c.copy.then}
                        name={PLUGIN_COMMANDS[1]}
                        text={PLUGIN_COMMANDS[1]}
                    />
                </>
            );
        case "command":
            return <CopyText c={c.copy} label={item.label} name={item.text} text={item.text} />;
        case "address":
            return <CopyText c={c.copy} label={c.copy.address} text={SUPPORT_MCP_ADDRESS} />;
        case "preference":
            return <CopyText c={c.copy} text={QUICK_START_PREFERENCE[lang]} plain />;
        case "term":
            return <Term alt={item.alt} name={item.name} open={c.enlarge} />;
        case "shot":
            return <GenosShot alt={item.alt} lang={lang} name={item.name} open={c.enlarge} />;
        case "flow":
            return (
                <div className="lp-qs-flow">
                    <Flow steps={item.steps} />
                    <p className="lp-caption">{item.note}</p>
                </div>
            );
        case "clip":
            return <Clip lang={lang} name={item.name} sizes={CLIP_SIZES} />;
        case "panel": {
            const shot = GUIDE_SHOTS.connect[lang];
            return (
                <Picture
                    alt={item.alt}
                    open={c.enlarge}
                    size={[shot.width, shot.height]}
                    src={`/lp/guide/${lang}/connect@2x.webp`}
                />
            );
        }
    }
}

function Steps({
    steps,
    c,
    lang,
}: {
    steps: readonly QuickStartStep[];
    c: QuickStartCopy;
    lang: Lang;
}) {
    return (
        <ol className="lp-qs-steps">
            {steps.map((step) => (
                <li key={step.title}>
                    <div className="lp-qs-steps__text">
                        <h3 className="lp-h3">{step.title}</h3>
                        <p className="lp-body">
                            <Inline text={step.body} />
                        </p>
                    </div>
                    {step.show?.map((item, i) => (
                        <Show key={i} c={c} item={item} lang={lang} />
                    ))}
                </li>
            ))}
        </ol>
    );
}

function Connect({ c, lang }: { c: QuickStartCopy; lang: Lang }) {
    const id = useId();
    const [app, setApp] = useState<QuickStartApp>("claudeCode");
    const refs = useRef<Partial<Record<QuickStartApp, HTMLButtonElement | null>>>({});
    const tab = c.connect.tabs[app];
    const clip = APP_CLIP[app];

    // Arrow keys move between tabs (WAI-ARIA tabs pattern, automatic activation).
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!delta) return;
        event.preventDefault();
        const next = APPS[(APPS.indexOf(app) + delta + APPS.length) % APPS.length];
        setApp(next);
        refs.current[next]?.focus();
    };

    return (
        <>
            <div
                aria-label={c.connect.tabsLabel}
                className="lp-tabs"
                role="tablist"
                onKeyDown={onKeyDown}
            >
                {APPS.map((key) => (
                    <button
                        key={key}
                        ref={(el) => {
                            refs.current[key] = el;
                        }}
                        aria-controls={`${id}-panel`}
                        aria-selected={key === app}
                        id={`${id}-${key}`}
                        role="tab"
                        tabIndex={key === app ? 0 : -1}
                        type="button"
                        onClick={() => setApp(key)}
                    >
                        {c.connect.tabs[key].label}
                    </button>
                ))}
            </div>
            <div
                key={app}
                aria-labelledby={`${id}-${app}`}
                className="lp-stack-m"
                id={`${id}-panel`}
                role="tabpanel"
            >
                {clip && <Clip lang={lang} name={clip} sizes={CLIP_SIZES} />}
                <Steps c={c} lang={lang} steps={tab.steps} />
                {tab.after && (
                    <p className="lp-small lp-qs-after">
                        <Inline text={tab.after} />
                    </p>
                )}
            </div>
        </>
    );
}

function Section({
    id,
    heading,
    lead,
    children,
}: {
    id: (typeof SECTIONS)[number];
    heading: string;
    lead?: string;
    children: ReactNode;
}) {
    return (
        <section className="lp-qs-section" id={id}>
            <div className="lp-stack-s">
                <h2 className="lp-h2">{heading}</h2>
                {lead && (
                    <p className="lp-lead">
                        <Inline text={lead} />
                    </p>
                )}
            </div>
            {children}
        </section>
    );
}

function Skills({ c }: { c: QuickStartCopy["skills"] }) {
    return (
        <>
            <div className="lp-stack-s">
                <h3 className="lp-h3">{c.generalHeading}</h3>
                <dl className="lp-qs-skills">
                    {c.general.map(([name, does]) => (
                        <div key={name}>
                            <dt>
                                <code className="lp-code" translate="no">
                                    {name}
                                </code>
                            </dt>
                            <dd>{does}</dd>
                        </div>
                    ))}
                </dl>
            </div>
            <div className="lp-stack-s">
                <h3 className="lp-h3">{c.packsHeading}</h3>
                <p className="lp-body">
                    <Inline text={c.packsLead} />
                </p>
                <dl className="lp-qs-skills lp-qs-skills--packs">
                    {c.packs.map((p) => (
                        <div key={p.pack}>
                            <dt>
                                {p.who}
                                <code className="lp-code" translate="no">
                                    {p.pack}
                                </code>
                            </dt>
                            <dd>
                                <code className="lp-code" translate="no">
                                    {p.example}
                                </code>
                                <span>{p.does}</span>
                            </dd>
                        </div>
                    ))}
                </dl>
            </div>
        </>
    );
}

function QuickStartBody({ lang }: { lang: Lang }) {
    const c = QUICK_START_COPY[lang];
    const { hash } = useLocation();
    useDocumentMeta({ ...QUICK_START_META[lang], lang });
    const offer = useOfferLine(lang);

    // The first month is promised only while the server offers it, as on /plans.
    const [freeMonth, setFreeMonth] = useState(false);
    useEffect(() => {
        let cancelled = false;
        void fetchPublicBillingPlans().then((plans) => {
            if (!cancelled) setFreeMonth(plans?.first_month_offer === true);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    // The page is a lazy chunk, so the browser looked for its #section before it was there.
    useEffect(() => {
        if (SECTIONS.some((s) => `#${s}` === hash)) {
            document.getElementById(hash.slice(1))?.scrollIntoView();
        }
    }, [hash]);

    const headings: Record<(typeof SECTIONS)[number], string> = {
        connect: c.connect.heading,
        setup: c.setup.heading,
        work: c.work.heading,
        skills: c.skills.heading,
        trouble: c.trouble.heading,
    };

    return (
        <>
            <header className="lp-pagehead">
                <div className="lp-container lp-container--quick lp-stack-s">
                    <h1 className="lp-title">{c.title}</h1>
                    <p className="lp-lead">{c.lead}</p>
                    <p className="lp-small">
                        <Inline text={c.plan} />
                        {freeMonth && <> {c.freeMonth}</>}
                    </p>
                    {/* Named only while the server says the offer is on (MIP-4208). */}
                    {offer && <p className="lp-small">{offer}</p>}
                </div>
            </header>

            <div className="lp-container lp-container--quick lp-pagebody lp-qs">
                <QuickStartDiagram d={c.diagram} />

                <nav aria-label={c.onThisPage} className="lp-qs-toc">
                    {SECTIONS.map((s) => (
                        <a key={s} href={`#${s}`}>
                            {headings[s]}
                        </a>
                    ))}
                </nav>

                <Section heading={c.connect.heading} id="connect" lead={c.connect.lead}>
                    <Connect c={c} lang={lang} />
                </Section>

                <Section heading={c.setup.heading} id="setup" lead={c.setup.lead}>
                    <Clip lang={lang} name="claude-setup" sizes={CLIP_SIZES} />
                    <Steps c={c} lang={lang} steps={c.setup.steps} />
                    <details className="lp-qs-rules">
                        <summary>{c.setup.rulesSummary}</summary>
                        <p className="lp-small">{c.setup.rulesNote}</p>
                        {/* Focusable, so the box can be scrolled with the keyboard. */}
                        <pre lang="en" tabIndex={0}>
                            {RULES_TEXT}
                        </pre>
                    </details>
                    <div className="lp-stack-s">
                        <h3 className="lp-h3">{c.setup.changeHeading}</h3>
                        <ul className="lp-qs-list">
                            {c.setup.change.map((line) => (
                                <li key={line}>
                                    <Inline text={line} />
                                </li>
                            ))}
                        </ul>
                        <p className="lp-small">{c.setup.otherApps}</p>
                    </div>
                </Section>

                <Section heading={c.work.heading} id="work" lead={c.work.lead}>
                    <Clip lang={lang} name="claude-bug" sizes={CLIP_SIZES} />
                    <Steps c={c} lang={lang} steps={c.work.steps} />
                    <p className="lp-caption">{c.work.source}</p>
                </Section>

                <Section heading={c.skills.heading} id="skills" lead={c.skills.lead}>
                    <Clip lang={lang} name="claude-plan" sizes={CLIP_SIZES} />
                    <Skills c={c.skills} />
                </Section>

                <Section heading={c.trouble.heading} id="trouble">
                    <div className="lp-faq">
                        {c.trouble.items.map((item) => (
                            <details key={item.q}>
                                <summary>
                                    {item.q}
                                    <span className="lp-qs-plus" aria-hidden>
                                        +
                                    </span>
                                </summary>
                                <div>
                                    <p>
                                        <Inline text={item.a} />
                                    </p>
                                    {item.shot && (
                                        <GenosShot
                                            alt={item.shot.alt}
                                            lang={lang}
                                            name={item.shot.name}
                                            open={c.enlarge}
                                        />
                                    )}
                                </div>
                            </details>
                        ))}
                    </div>
                </Section>

                <section className="lp-stack-s">
                    <h2 className="lp-h3">{c.next.heading}</h2>
                    <ul className="lp-qs-list">
                        {c.next.links.map((l) => (
                            <li key={l.to}>
                                <Link className="lp-qs-link" to={l.to}>
                                    {l.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </>
    );
}

export default function QuickStartPage() {
    return <LpShell active={null}>{({ lang }) => <QuickStartBody lang={lang} />}</LpShell>;
}
