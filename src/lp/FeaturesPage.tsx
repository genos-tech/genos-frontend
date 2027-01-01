import { useState } from "react";
import type React from "react";
import {
    ArrowRight,
    Bell,
    Bot,
    CalendarDays,
    ChartNoAxesGantt,
    Code2,
    FileText,
    Flag,
    Inbox,
    ListChecks,
    MessageSquareText,
    Plug,
    Search,
    Sparkles,
    Wand2,
    Waypoints,
    Workflow,
} from "lucide-react";
import { Link } from "react-router-dom";

import { I18nProvider, useTranslation } from "../i18n";
import { withDemoPage } from "../i18n/sections/demoPage";
import { withFeaturesPage } from "../i18n/sections/featuresPage";
import { withSettings } from "../i18n/sections/settings";
import { GRAPH_VIEWS_COPY } from "./copy/graphViews";
import { FeaturesMore } from "./FeaturesMore";
import { Clip, ClipStill } from "./kit/Clip";
import type { ClipName } from "./kit/clips";
import { DEMO_URL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { TabPanel, Tabs } from "./kit/Tabs";
import { useSyncAppLocale } from "./kit/useSyncAppLocale";
import type { Lang } from "./lpLang";
import { FEATURES_META } from "./seo/pageHeads";
import { shortcutRows } from "./shortcutRows";
import { useDocumentMeta } from "./useDocumentMeta";

// Order + icon for each entry in `t.featuresPage.features.items`.
//
// The order is read in ROWS of three, because that is what the grid renders at wide widths: each
// row is a theme rather than an arbitrary run (the places work lives, the ways it reaches you,
// Genos AI, and the ways in from outside). A card added to the wrong row still renders; it just
// stops the page explaining itself. The keys are code-side on purpose: the catalogs are only values.
const FEATURE_ORDER = [
    "chat",
    "tasks",
    "notes",

    "inbox",
    "calendar",
    "notifications",

    "spotlight",
    "genos",
    "agent",

    "integrations",
    "developers",
    "mcp",
] as const;

const FEATURE_ICONS: Record<(typeof FEATURE_ORDER)[number], React.ComponentType> = {
    chat: MessageSquareText,
    tasks: ListChecks,
    notes: FileText,
    inbox: Inbox,
    calendar: CalendarDays,
    notifications: Bell,
    spotlight: Search,
    genos: Sparkles,
    agent: Bot,
    integrations: Plug,
    developers: Code2,
    mcp: Wand2,
};

/**
 * The clip on a feature's card. A card is too narrow to read a clip in, so it shows the still, which
 * opens the clip large. `plan`: the film shows something this plan adds, and the card does not say so.
 */
const FEATURE_CLIPS: Partial<Record<(typeof FEATURE_ORDER)[number], ClipName>> = {
    chat: "thread-to-task",
    tasks: "line-map",
    notes: "write-together",
    inbox: "day-ready",
    notifications: "message-back",
    spotlight: "find-anything",
    genos: "answer-check",
    agent: "thread-to-plan",
    mcp: "you-choose",
};
const CLIP_PLAN: Partial<Record<ClipName, string>> = {
    "day-ready": "Core",
    "thread-to-plan": "Pro",
};

const GRAPH_VIEWS = [
    { key: "lineMap", clip: "line-map", Icon: Waypoints },
    { key: "runway", clip: "runway", Icon: Flag },
    { key: "workload", clip: "workload", Icon: ChartNoAxesGantt },
    { key: "graph", clip: "graph-links", Icon: Workflow },
] as const;

/** The task graph's four views, one film each (Ken's yes on MIP-3213). */
function GraphViews({ lang }: { lang: Lang }) {
    const copy = GRAPH_VIEWS_COPY[lang];
    const [active, setActive] = useState<(typeof GRAPH_VIEWS)[number]["key"]>("lineMap");
    const view = GRAPH_VIEWS.find((v) => v.key === active) ?? GRAPH_VIEWS[0];
    return (
        <section className="lp-section" id="task-graph">
            <div className="lp-container lp-stack-l">
                <div className="lp-head">
                    <p className="lp-kicker">{copy.kicker}</p>
                    <h2 className="lp-h2">{copy.title}</h2>
                </div>
                <Tabs
                    active={view.key}
                    idPrefix="lp-graph"
                    label={copy.kicker}
                    tabs={GRAPH_VIEWS.map(({ key, Icon }) => ({
                        key,
                        label: copy.views[key].label,
                        Icon,
                    }))}
                    onChange={setActive}
                />
                <TabPanel className="lp-stack-m lp-graph-view" idPrefix="lp-graph" tab={view.key}>
                    <p className="lp-lead">{copy.views[view.key].line}</p>
                    <Clip
                        key={view.key}
                        lang={lang}
                        name={view.clip}
                        sizes="(max-width: 960px) 100vw, 960px"
                    />
                </TabPanel>
                <Link className="lp-link" to="/docs/task-graph">
                    {copy.link}
                    <ArrowRight size={16} aria-hidden />
                </Link>
            </div>
        </section>
    );
}

function FeaturesBody({ lang, appHref }: { lang: Lang; appHref: (url: string) => string }) {
    const { t } = useTranslation(withSettings, withFeaturesPage, withDemoPage);
    const copy = t.featuresPage;
    // Keys from the registry for this visitor's system; the catalog holds the labels.
    const shortcuts = shortcutRows(copy.shortcuts.items, t.settings.shortcuts.global.cycleCombo);
    useSyncAppLocale(lang);
    useDocumentMeta({
        title: FEATURES_META[lang].title,
        description: FEATURES_META[lang].description,
        ogTitle: FEATURES_META[lang].title,
        ogDescription: FEATURES_META[lang].description,
        lang,
    });

    return (
        <>
            <section className="lp-hero">
                <div className="lp-container">
                    <div className="lp-hero__copy lp-stack-m">
                        <h1 className="lp-display">{copy.hero.title}</h1>
                        <p className="lp-lead">{copy.hero.lead}</p>
                        <div className="lp-actions" style={{ paddingTop: 8 }}>
                            <a
                                className="lp-btn lp-btn--primary"
                                data-cta="features_hero_try_demo"
                                href={appHref(DEMO_URL)}
                            >
                                {copy.footerCta.button}
                                <ArrowRight size={16} aria-hidden />
                            </a>
                            <Link className="lp-btn lp-btn--secondary" to="/demo-guide">
                                {t.demoPage.hero.badge}
                            </Link>
                        </div>
                    </div>
                    <div style={{ marginTop: 48, maxWidth: 960 }}>
                        <Clip
                            lang={lang}
                            name="table-or-board"
                            sizes="(max-width: 960px) 100vw, 960px"
                            priority
                        />
                    </div>
                </div>
            </section>

            <section className="lp-section" id="start">
                <div className="lp-container lp-stack-l">
                    <div className="lp-head">
                        <p className="lp-kicker">{copy.gettingStarted.eyebrow}</p>
                        <h2 className="lp-h2">{copy.gettingStarted.title}</h2>
                        <p className="lp-lead">{copy.gettingStarted.lead}</p>
                    </div>
                    <ol className="lp-steps">
                        {copy.gettingStarted.steps.map((step, index) => (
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
                </div>
            </section>

            <GraphViews lang={lang} />

            <section className="lp-section lp-section--subtle" id="features">
                <div className="lp-container lp-stack-l">
                    <div className="lp-head">
                        <p className="lp-kicker">{copy.features.eyebrow}</p>
                        <h2 className="lp-h2">{copy.features.title}</h2>
                        <p className="lp-lead">{copy.features.lead}</p>
                    </div>
                    <div className="lp-grid lp-grid--3">
                        {FEATURE_ORDER.map((key) => {
                            const item = copy.features.items[key];
                            const Icon = FEATURE_ICONS[key];
                            const clip = FEATURE_CLIPS[key];
                            return (
                                <div key={key} className="lp-item lp-item--clip">
                                    <span className="lp-item__icon" aria-hidden>
                                        <Icon />
                                    </span>
                                    <h3 className="lp-h3">{item.title}</h3>
                                    <p className="lp-body">{item.desc}</p>
                                    <ul className="lp-dots">
                                        {item.bullets.map((bullet) => (
                                            <li key={bullet}>{bullet}</li>
                                        ))}
                                    </ul>
                                    {clip && (
                                        <ClipStill
                                            badge={CLIP_PLAN[clip]}
                                            lang={lang}
                                            name={clip}
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* What left the home page (MIP-4208). */}
            <FeaturesMore lang={lang} />

            <section className="lp-section" id="shortcuts">
                <div className="lp-container lp-split" style={{ alignItems: "start" }}>
                    <div className="lp-stack-m">
                        <p className="lp-kicker">{copy.shortcuts.eyebrow}</p>
                        <h2 className="lp-h2">{copy.shortcuts.title}</h2>
                        <p className="lp-small">{copy.shortcuts.platformNote}</p>
                    </div>
                    <ul className="lp-rows" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                        {shortcuts.map((shortcut) => (
                            <li key={shortcut.label} className="lp-row">
                                <span>{shortcut.label}</span>
                                <kbd className="lp-kbd" translate="no">
                                    {shortcut.keys}
                                </kbd>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <section className="lp-section lp-section--flush" style={{ paddingTop: 0 }}>
                <div className="lp-container">
                    <div className="lp-cta">
                        <div className="lp-stack-s">
                            <h2 className="lp-h2">{copy.footerCta.title}</h2>
                            <p className="lp-body">{copy.footerCta.body}</p>
                        </div>
                        <div className="lp-actions">
                            <a
                                className="lp-btn lp-btn--primary"
                                data-cta="features_closing_try_demo"
                                href={appHref(DEMO_URL)}
                            >
                                {copy.footerCta.button}
                                <ArrowRight size={16} aria-hidden />
                            </a>
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}

export default function GenosFeaturesPage() {
    return (
        <I18nProvider>
            <LpShell active="features" followsApp>
                {({ lang, appHref }) => <FeaturesBody appHref={appHref} lang={lang} />}
            </LpShell>
        </I18nProvider>
    );
}
