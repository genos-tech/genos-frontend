import "./lp.css";

import { forwardRef, useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { analytics } from "../../services/analytics";
import { chooseConsent, useMarketingConsent } from "../../services/marketingConsent";
import { trackCtaClicked, trackMarketingPageview } from "../../services/marketingFunnel";
import { armDemoLink } from "../../utils/demoIntent";
import { useLpLang, type Lang } from "../lpLang";
import { DESKTOP_DOWNLOAD_ON } from "../seo/desktopDownload";
import { IOS_APP_URL } from "../seo/iosApp";
import { ConsentBanner } from "./ConsentBanner";
import { APP_URL, CONTACT_EMAIL, DEMO_URL, LINKEDIN_URL, SIGNUP_URL, X_URL } from "./links";
import { useLpMode } from "./lpTheme";
import { useLpScrollReset } from "./useLpScrollReset";

export type NavKey = "home" | "features" | "developers" | "plans" | "blog" | "demo" | null;

const SHELL = {
    ja: {
        skip: "本文へスキップ",
        nav: {
            features: "機能",
            demo: "デモの見方",
            developers: "MCP・開発者",
            plans: "料金",
            blog: "ブログ",
        },
        signIn: "ログイン",
        tryDemo: "デモを試す",
        menu: "メニュー",
        closeMenu: "メニューを閉じる",
        dark: "ダークモードにする",
        light: "ライトモードにする",
        lang: "表示言語",
        tagline: "AIに任せる。仕事の記録は、あなたの手元に。",
        cols: {
            product: "プロダクト",
            forYou: "使い方別",
            resources: "リソース",
            company: "Genosについて",
        },
        links: {
            features: "機能",
            demo: "デモの見方",
            plans: "料金",
            download: "Mac版アプリ",
            iphone: "iPhone版アプリ",
            developers: "MCP・開発者",
            integrations: "連携",
            compare: "Slack・Notion・Jira と並べて",
            research: "研究・研究室",
            teams: "業務チーム",
            projects: "プロジェクト・スタートアップ",
            students: "学生・ゼミ",
            useCases: "使い方の例",
            blog: "ブログ",
            support: "サポート",
            docs: "ドキュメント",
            security: "セキュリティ",
            privacy: "プライバシー",
            subprocessors: "サブプロセッサー一覧",
            cookies: "Cookie と分析",
            terms: "利用規約",
            communityRules: "コミュニティルール",
            legalNotice: "特定商取引法に基づく表記",
            signup: "無料で始める",
            about: "Genosについて",
            press: "プレス・ブランド素材",
            contact: "お問い合わせ",
        },
        social: { x: "XのGenos", linkedin: "LinkedInのGenos" },
        rights: "Genos. All rights reserved.",
        analyticsSettings: "Cookie・分析の設定",
        analyticsIsOff: "このブラウザでは分析は停止中です。",
        analyticsIsOn: "このブラウザでは分析を許可しています。",
    },
    en: {
        skip: "Skip to content",
        nav: {
            features: "Features",
            demo: "Demo guide",
            developers: "MCP & developers",
            plans: "Pricing",
            blog: "Blog",
        },
        signIn: "Sign in",
        tryDemo: "Try the demo",
        menu: "Menu",
        closeMenu: "Close menu",
        dark: "Switch to dark mode",
        light: "Switch to light mode",
        lang: "Language",
        tagline: "Let AI do the work. Keep the record in your hands.",
        cols: {
            product: "Product",
            forYou: "Made for",
            resources: "Resources",
            company: "Genos",
        },
        links: {
            features: "Features",
            demo: "Demo guide",
            plans: "Pricing",
            download: "Mac app",
            iphone: "iPhone app",
            developers: "MCP & developers",
            integrations: "Integrations",
            compare: "Next to Slack, Notion, Jira",
            research: "Research and labs",
            teams: "Business teams",
            projects: "Projects and startups",
            students: "Students",
            useCases: "Use cases",
            blog: "Blog",
            support: "Support",
            docs: "Docs",
            security: "Security",
            privacy: "Privacy",
            subprocessors: "Subprocessors",
            cookies: "Cookies & analytics",
            terms: "Terms of Service",
            communityRules: "Community Rules",
            legalNotice: "Legal notice",
            signup: "Start free",
            about: "About",
            press: "Press and brand",
            contact: "Contact",
        },
        social: { x: "Genos on X", linkedin: "Genos on LinkedIn" },
        rights: "Genos. All rights reserved.",
        analyticsSettings: "Cookie and analytics settings",
        analyticsIsOff: "Analytics is off in this browser.",
        analyticsIsOn: "Analytics is on in this browser.",
    },
} as const;

/**
 * The footer control that reopens the analytics choice (MIP-1742, MIP-1778). It writes
 * nothing itself: it opens the consent banner, where "Accept" or "Reject" is recorded. The
 * status next to it says what is in force, so the page says whether analytics is on.
 */
const AnalyticsSettings = forwardRef<
    HTMLButtonElement,
    {
        t: (typeof SHELL)[Lang];
        state: "accepted" | "rejected" | "none";
        allowed: boolean;
        onOpen: () => void;
    }
>(function AnalyticsSettings({ t, state, allowed, onOpen }, ref) {
    return (
        <span className="lp-footer__analytics">
            <span role="status">
                {state === "none" ? "" : allowed ? t.analyticsIsOn : t.analyticsIsOff}
            </span>
            <button ref={ref} className="lp-footer__switch" type="button" onClick={onOpen}>
                {t.analyticsSettings}
            </button>
        </span>
    );
});

type ShellApi = {
    lang: Lang;
    /** An app link that carries the visitor's language choice (`useLpLang`). */
    appHref: (base: string) => string;
};

/**
 * The frame every marketing page shares: header (nav, language, light/dark,
 * sign in, try the demo), the page, and the footer. Pages render inside it
 * through a function child, so they get the language and the app-link helper
 * without each re-implementing the toggle.
 */
export function LpShell({
    active,
    children,
}: {
    active: NavKey;
    children: (api: ShellApi) => ReactNode;
}) {
    const { lang, setLang, appHref } = useLpLang();
    useLpScrollReset();
    const { mode, toggleMode, style } = useLpMode();
    const [menuOpen, setMenuOpen] = useState(false);
    const t = SHELL[lang];
    // The home page leads to sign-up (MIP-4208); every other page keeps the demo button.
    const main =
        active === "home"
            ? { name: "signup", label: t.links.signup, href: SIGNUP_URL }
            : { name: "try_demo", label: t.tryDemo, href: DEMO_URL };
    const year = new Date().getFullYear();

    // Consent and the funnel (MIP-1778). Nothing below sends anything until the visitor has
    // accepted: `consent.allowed` is false before that, and `analytics` is not even started.
    const { pathname } = useLocation();
    const consent = useMarketingConsent();
    const [reopened, setReopened] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const bannerRef = useRef<HTMLElement>(null);
    const settingsRef = useRef<HTMLButtonElement>(null);
    const latest = useRef({ lang, pathname });
    useEffect(() => {
        latest.current = { lang, pathname };
    }, [lang, pathname]);

    // The app's body floor (index.css: 280 CSS px on phones) would push these pages sideways
    // at 195 CSS px (MIP-1851), so the marketing pages drop it while they are mounted.
    useEffect(() => {
        document.body.classList.add("lp-body");
        return () => document.body.classList.remove("lp-body");
    }, []);

    // A page view for each marketing page, and for the page the visitor was on when they
    // accepted. The language is read when the page is entered; switching it is not a new view.
    useEffect(() => {
        if (consent.allowed) trackMarketingPageview(pathname, latest.current.lang);
    }, [pathname, consent.allowed]);

    // One delegated listener: any element carrying a `data-cta` name reports its press.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;
        const onClick = (event: MouseEvent) => {
            const target = event.target instanceof Element ? event.target : null;
            const cta = target?.closest("[data-cta]")?.getAttribute("data-cta") ?? null;
            // "Try the demo" starts the demo on the next page, in this same press (MIP-3256).
            const demo = target?.closest('a[data-cta$="try_demo"]');
            // Only a plain press: a new tab does not get this tab's mark.
            const plain =
                event.button === 0 &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                !event.altKey;
            if (plain && demo instanceof HTMLAnchorElement) armDemoLink(demo);
            // A no-op unless the visitor accepted (checked inside).
            if (cta) trackCtaClicked(cta, latest.current.pathname, latest.current.lang);
        };
        root.addEventListener("click", onClick);
        return () => root.removeEventListener("click", onClick);
    }, []);

    const showBanner = consent.needed || reopened;
    useEffect(() => {
        if (reopened) bannerRef.current?.focus();
    }, [reopened]);
    const choose = (choice: "accepted" | "rejected") => {
        chooseConsent(choice);
        if (reopened) {
            setReopened(false);
            settingsRef.current?.focus();
        }
    };

    useEffect(() => {
        if (!menuOpen) return undefined;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") setMenuOpen(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [menuOpen]);

    const navItems: Array<{ key: Exclude<NavKey, "home" | null>; to: string }> = [
        { key: "features", to: "/features-guide" },
        { key: "demo", to: "/demo-guide" },
        { key: "developers", to: "/developers" },
        { key: "plans", to: "/plans" },
        { key: "blog", to: "/blog" },
    ];

    // The language switch sits in the header on wide screens and in the menu on narrow ones
    // (MIP-1851): beside the logo, the theme switch and the menu button it does not fit at
    // 195 CSS px. One markup in two places; CSS shows one of them.
    const langSwitch = (className: string) => (
        <div aria-label={t.lang} className={`lp-seg ${className}`} role="group">
            {(["ja", "en"] as Lang[]).map((item) => (
                <button
                    key={item}
                    aria-pressed={lang === item}
                    lang={item}
                    type="button"
                    onClick={() => setLang(item)}
                >
                    {item === "ja" ? "日本語" : "EN"}
                </button>
            ))}
        </div>
    );

    return (
        <div ref={rootRef} className="lp-root" data-mode={mode} lang={lang} style={style}>
            <a
                className="lp-btn lp-btn--secondary lp-skip"
                href="#lp-main"
                onClick={() => document.getElementById("lp-main")?.focus()}
            >
                {t.skip}
            </a>
            {showBanner && <ConsentBanner ref={bannerRef} lang={lang} onChoose={choose} />}
            <header className="lp-header">
                <div className="lp-container lp-header__row">
                    <Link aria-label="Genos" className="lp-logo" to="/home">
                        <img alt="" height={28} src="/genos-logo.png" width={28} />
                        <span className="lp-logo__name">Genos</span>
                    </Link>
                    <nav aria-label="Genos" className="lp-nav">
                        {navItems.map((item) => (
                            <Link
                                key={item.key}
                                aria-current={active === item.key ? "page" : undefined}
                                to={item.to}
                            >
                                {t.nav[item.key]}
                            </Link>
                        ))}
                    </nav>
                    <div className="lp-header__end">
                        {langSwitch("lp-header__lang")}
                        <button
                            aria-label={mode === "dark" ? t.light : t.dark}
                            className="lp-btn lp-btn--ghost lp-icon-btn"
                            type="button"
                            onClick={toggleMode}
                        >
                            {mode === "dark" ? (
                                <Sun size={18} aria-hidden />
                            ) : (
                                <Moon size={18} aria-hidden />
                            )}
                        </button>
                        <a
                            className="lp-btn lp-btn--ghost lp-btn--sm lp-only-wide"
                            data-cta="nav_sign_in"
                            href={appHref(`${APP_URL}/signin`)}
                        >
                            {t.signIn}
                        </a>
                        <a
                            className="lp-btn lp-btn--primary lp-btn--sm lp-only-wide"
                            data-cta={`nav_${main.name}`}
                            href={appHref(main.href)}
                        >
                            {main.label}
                        </a>
                        <button
                            aria-controls="lp-menu"
                            aria-expanded={menuOpen}
                            aria-label={menuOpen ? t.closeMenu : t.menu}
                            className="lp-btn lp-btn--ghost lp-icon-btn lp-only-narrow"
                            type="button"
                            onClick={() => setMenuOpen((open) => !open)}
                        >
                            {menuOpen ? (
                                <X size={20} aria-hidden />
                            ) : (
                                <Menu size={20} aria-hidden />
                            )}
                        </button>
                    </div>
                </div>
            </header>

            {menuOpen && (
                <div className="lp-menu" id="lp-menu">
                    {/* The scrim is a real button (a click outside the panel closes the menu), not a
                        clickable div: it is also reachable by keyboard-less assistive tech. */}
                    <button
                        aria-label={t.closeMenu}
                        className="lp-menu__scrim"
                        tabIndex={-1}
                        type="button"
                        onClick={() => setMenuOpen(false)}
                    />
                    <nav aria-label="Genos" className="lp-menu__panel">
                        {navItems.map((item) => (
                            <Link
                                key={item.key}
                                aria-current={active === item.key ? "page" : undefined}
                                to={item.to}
                                onClick={() => setMenuOpen(false)}
                            >
                                {t.nav[item.key]}
                            </Link>
                        ))}
                        <div className="lp-actions" style={{ marginTop: 12 }}>
                            <a
                                className="lp-btn lp-btn--primary"
                                data-cta={`menu_${main.name}`}
                                href={appHref(main.href)}
                            >
                                {main.label}
                            </a>
                            <a
                                className="lp-btn lp-btn--secondary"
                                data-cta="menu_sign_in"
                                href={appHref(`${APP_URL}/signin`)}
                            >
                                {t.signIn}
                            </a>
                        </div>
                        {langSwitch("lp-menu__lang")}
                    </nav>
                </div>
            )}

            {/* tabIndex -1: the skip link moves focus here; it stays out of the tab order. */}
            <main id="lp-main" tabIndex={-1}>
                {children({ lang, appHref })}
            </main>

            <footer className="lp-footer">
                <div className="lp-container">
                    <div className="lp-footer__grid">
                        <div className="lp-stack-s">
                            <Link className="lp-logo" to="/home">
                                <img alt="" height={28} src="/genos-logo.png" width={28} />
                                <span>Genos</span>
                            </Link>
                            <p>{t.tagline}</p>
                        </div>
                        <div>
                            <h2>{t.cols.product}</h2>
                            <ul>
                                <li>
                                    <Link to="/features-guide">{t.links.features}</Link>
                                </li>
                                <li>
                                    <Link to="/demo-guide">{t.links.demo}</Link>
                                </li>
                                <li>
                                    <Link to="/plans">{t.links.plans}</Link>
                                </li>
                                {DESKTOP_DOWNLOAD_ON && (
                                    <li>
                                        <Link to="/download">{t.links.download}</Link>
                                    </li>
                                )}
                                {IOS_APP_URL && (
                                    <li>
                                        <a data-cta="footer_app_store" href={IOS_APP_URL}>
                                            {t.links.iphone}
                                        </a>
                                    </li>
                                )}
                                <li>
                                    <Link to="/developers">{t.links.developers}</Link>
                                </li>
                                <li>
                                    <Link to="/integrations">{t.links.integrations}</Link>
                                </li>
                                <li>
                                    <Link to="/compare">{t.links.compare}</Link>
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h2>{t.cols.forYou}</h2>
                            <ul>
                                <li>
                                    <Link to="/for-research">{t.links.research}</Link>
                                </li>
                                <li>
                                    <Link to="/for-teams">{t.links.teams}</Link>
                                </li>
                                <li>
                                    <Link to="/for-projects">{t.links.projects}</Link>
                                </li>
                                <li>
                                    <Link to="/for-students">{t.links.students}</Link>
                                </li>
                                <li>
                                    <Link to="/use-cases">{t.links.useCases}</Link>
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h2>{t.cols.resources}</h2>
                            <ul>
                                <li>
                                    <Link to="/blog">{t.links.blog}</Link>
                                </li>
                                <li>
                                    <Link to="/support">{t.links.support}</Link>
                                </li>
                                <li>
                                    <Link to="/docs">{t.links.docs}</Link>
                                </li>
                                <li>
                                    <Link to="/security">{t.links.security}</Link>
                                </li>
                                <li>
                                    <Link to="/privacy">{t.links.privacy}</Link>
                                </li>
                                <li>
                                    <Link to="/subprocessors">{t.links.subprocessors}</Link>
                                </li>
                                <li>
                                    <Link to="/cookies">{t.links.cookies}</Link>
                                </li>
                                <li>
                                    <Link to="/terms">{t.links.terms}</Link>
                                </li>
                                <li>
                                    <Link to="/community-rules">{t.links.communityRules}</Link>
                                </li>
                                <li>
                                    <Link to="/legal">{t.links.legalNotice}</Link>
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h2>{t.cols.company}</h2>
                            <ul>
                                <li>
                                    <a data-cta="footer_signup" href={appHref(SIGNUP_URL)}>
                                        {t.links.signup}
                                    </a>
                                </li>
                                <li>
                                    <Link to="/about">{t.links.about}</Link>
                                </li>
                                <li>
                                    <Link to="/about#press">{t.links.press}</Link>
                                </li>
                                <li>
                                    <Link to="/contact">{t.links.contact}</Link>
                                </li>
                                <li>
                                    <a
                                        aria-label={t.social.x}
                                        data-cta="footer_x"
                                        href={X_URL}
                                        rel="noopener noreferrer"
                                        target="_blank"
                                    >
                                        X
                                    </a>
                                </li>
                                <li>
                                    <a
                                        aria-label={t.social.linkedin}
                                        data-cta="footer_linkedin"
                                        href={LINKEDIN_URL}
                                        rel="noopener noreferrer"
                                        target="_blank"
                                    >
                                        LinkedIn
                                    </a>
                                </li>
                            </ul>
                        </div>
                    </div>
                    <div className="lp-footer__base">
                        <span>
                            © {year} {t.rights}
                        </span>
                        {analytics.isConfigured() && (
                            <AnalyticsSettings
                                ref={settingsRef}
                                allowed={consent.allowed}
                                state={consent.state}
                                t={t}
                                onOpen={() => setReopened(true)}
                            />
                        )}
                        <span translate="no">{CONTACT_EMAIL}</span>
                    </div>
                </div>
            </footer>
        </div>
    );
}
