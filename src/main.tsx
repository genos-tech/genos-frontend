import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/noto-sans-jp/index.css";
import "./index.css";

import { ComponentType, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Route, BrowserRouter as Router } from "react-router-dom";

import { AnalyticsRouteGate } from "./components/AnalyticsRouteGate";
import { startAnalyticsOutsideMarketing } from "./components/analyticsRouteGateHelpers";
import { PageNotFound } from "./components/layout/pageNotFound";
import { PublicPageLoadFailed } from "./components/ui/feedback/ScreenLoadFailed";
import { AuthGuard, GuestGuard } from "./features/admin/authGuard";
import {
    AcceptInviteHandler,
    AppReturnPage,
    JoinTeam,
    OAuthConsentPage,
    OAuthSuccessHandler,
    preloadAuthScreen,
    preloadJoinTeamLater,
    ResetPasswordForm,
    VerifyEmailHandler,
} from "./features/admin/authScreens";
import { AuthShell } from "./features/admin/components/AuthShell";
import { SignInForm } from "./features/admin/components/SignInForm";
import { SignUpForm } from "./features/admin/components/SignUpForm";
import { RootGate } from "./features/admin/RootGate";
import { OAUTH_INTEGRATIONS_ENABLED } from "./features/integrations/featureFlags";
import { KeptPage } from "./features/webPart/KeptPage";
import { followPhoneTextSize } from "./features/webPart/phoneTextSize";
import { preloadWebPartScreen } from "./features/webPart/preloadScreen";
import { hasApp, WEB_PART_PREFIX } from "./features/webPart/webPart";
import { ACCOUNT_PAGE } from "./features/webPart/webPartAddress";
import { installBootstrapAdapter } from "./services/bootstrap/bootstrapAdapter";
import { OpenInAppGate } from "./services/notifications/OpenInAppGate";
import { noteTeamOfLoad } from "./services/notifications/openInTeam";
import { noteArrival, watchOwnLinks } from "./services/notifications/openLinksInApp";
import { registerServiceWorkerOnBoot } from "./services/notifications/pushSubscription";
import { startStoredCodeCleanup } from "./services/notifications/storedCode";
import { startLongTaskObserver } from "./services/perfObserver";
import { startLabellingExternalLinks } from "./utils/labelExternalLinks";
import { lazyScreen, screenWhenLoaded } from "./utils/preloadableLazy";

import { App } from "./App";
import { AuthLayout } from "./AuthLayout";
import {
    applyDocumentLocale,
    bootI18n,
    loadLocale,
    resolveInitialLocale,
    resolveOwnLocale,
} from "./i18n";
import { LangPathRoutes } from "./lp/LangPathRoutes";
import type { SegmentKey } from "./lp/segments";
import { DESKTOP_DOWNLOAD_ON } from "./lp/seo/desktopDownload";
import { PRERENDER_ATTR } from "./lp/seo/injectHead";

// The public marketing pages are code-split away from the app entry.
// They are the only consumers of framer-motion, and nobody who opens
// /signin or /workspace ever renders one — statically importing them put
// `src/lp` plus the whole framer-motion / motion-dom tree into the entry
// chunk that every app session downloads.
//
// The trade runs the other way for marketing visitors, who now wait one
// extra round-trip for the page chunk after the entry evaluates. That is
// an acceptable price here because app sessions vastly outnumber
// marketing hits — but the real fix for /home is a separate Vite entry
// so it stops downloading the app shell at all. See the PR for that.
// Before anything makes an axios instance (MIP-2720).
installBootstrapAdapter();

// A link of another program may belong in the Mac app (MIP-3779). Read before the router changes
// the address.
noteArrival();
noteTeamOfLoad();
watchOwnLinks();

// The first steps of a new person (MIP-4187): a full page of its own, fetched when opened.
const FirstStepsPage = lazyScreen(
    () => import("./features/firstSteps/FirstStepsPage"),
    PublicPageLoadFailed
);

const GenosBlogArticlePage = lazyScreen(
    () => import("./lp/BlogArticlePage"),
    PublicPageLoadFailed
);
const GenosBlogPage = lazyScreen(() => import("./lp/BlogPage"), PublicPageLoadFailed);
const GenosDocsPage = lazyScreen(() => import("./lp/DocsPage"), PublicPageLoadFailed);
const GenosDemoPage = lazyScreen(() => import("./lp/DemoPage"), PublicPageLoadFailed);
const GenosDownloadPage = lazyScreen(() => import("./lp/DownloadPage"), PublicPageLoadFailed);
const GenosMigratePage = lazyScreen(() => import("./lp/MigratePage"), PublicPageLoadFailed);
const GenosIntegrationsPage = lazyScreen(
    () => import("./lp/IntegrationsPage"),
    PublicPageLoadFailed
);
const GenosUseCasesPage = lazyScreen(() => import("./lp/UseCasesPage"), PublicPageLoadFailed);
const GenosComparePage = lazyScreen(() => import("./lp/ComparePage"), PublicPageLoadFailed);
const GenosDevelopersPage = lazyScreen(() => import("./lp/DevelopersPage"), PublicPageLoadFailed);
const GenosFeaturesPage = lazyScreen(() => import("./lp/FeaturesPage"), PublicPageLoadFailed);
const GenosLandingPage = lazyScreen(() => import("./lp/LandingPage"), PublicPageLoadFailed);
const GenosLegalPage = lazyScreen(() => import("./lp/LegalPage"), PublicPageLoadFailed);
const GenosPlansPage = lazyScreen(() => import("./lp/PlansPage"), PublicPageLoadFailed);
const GenosQuickStartPage = lazyScreen(() => import("./lp/QuickStartPage"), PublicPageLoadFailed);
const GenosPrivacyPage = lazyScreen(() => import("./lp/PrivacyPage"), PublicPageLoadFailed);
const GenosCommunityRulesPage = lazyScreen(
    () => import("./lp/CommunityRulesPage"),
    PublicPageLoadFailed
);
const AccountPage = screenWhenLoaded(
    () => import("./features/webPart/AccountPage").then((module) => module.default),
    PublicPageLoadFailed
);
const GenosTermsPage = lazyScreen(() => import("./lp/TermsPage"), PublicPageLoadFailed);
const GenosSubprocessorsPage = lazyScreen(
    () => import("./lp/SubprocessorsPage"),
    PublicPageLoadFailed
);
const GenosCookiesPage = lazyScreen(() => import("./lp/CookiesPage"), PublicPageLoadFailed);
const GenosSegmentPage = lazyScreen(() => import("./lp/SegmentLandingPage"), PublicPageLoadFailed);
const GenosContactPage = lazyScreen(() => import("./lp/ContactPage"), PublicPageLoadFailed);
const GenosSupportPage = lazyScreen(() => import("./lp/SupportPage"), PublicPageLoadFailed);
const GenosSecurityPage = lazyScreen(() => import("./lp/SecurityPage"), PublicPageLoadFailed);
const GenosAboutPage = lazyScreen(() => import("./lp/AboutPage"), PublicPageLoadFailed);
const GenosAccessibilityPage = lazyScreen(
    () => import("./lp/AccessibilityPage"),
    PublicPageLoadFailed
);
const GenosChangelogPage = lazyScreen(() => import("./lp/ChangelogPage"), PublicPageLoadFailed);

// A screen of the Genos phone app opens its web part here (MIP-3500). No such address in a browser.
// Not `lazy()`: behind a fallback the token is asked for about 300 ms later (MIP-3743).
const WebPartEntry = screenWhenLoaded(
    () => import("./features/webPart/WebPartEntry").then((module) => module.default),
    PublicPageLoadFailed
);

// Initialize PostHog once, before React mounts, unless this first page is a public
// marketing page: those store nothing and send nothing until a visitor enters the app
// (MIP-1742; the route gate below covers a later client-side move into the app). No-ops
// when VITE_POSTHOG_KEY / VITE_POSTHOG_HOST are unset, so leaving them blank in
// .env.local is the local-dev kill switch.
startAnalyticsOutsideMarketing(window.location.pathname);

// Register the push service worker at boot. Previously registration only
// happened after the user granted notification permission, which meant a
// visitor who never touched the permission prompt had no service worker —
// and on iOS, no worker means the page can't become a push-capable
// installed PWA at all.
registerServiceWorkerOnBoot();
startStoredCodeCleanup();

if (hasApp()) preloadWebPartScreen(window.location.pathname);

// Dev-only: log main-thread tasks >50ms to the console. The observer is
// stripped from production builds by Vite's dead-code elimination on
// `import.meta.env.DEV`. See `services/perfObserver.ts` for the audit
// procedure (Phase 6.1 deliverable).
if (import.meta.env.DEV) {
    startLongTaskObserver();
}

// Suspense boundary for the lazy marketing pages. Deliberately wrapped
// per-route rather than around the whole <Routes>: an outer boundary
// would also catch suspensions from App.tsx's own lazy route homes and
// blank the workspace instead of letting their local fallbacks render.
//
// `fallback={null}` on purpose — these pages mount their own theme and
// i18n providers, so any spinner rendered here would be unthemed and
// flash the wrong colors before the real page swaps in.
const publicPage = (Page: ComponentType) => (
    <Suspense fallback={null}>
        <Page />
    </Suspense>
);

// Same isolation as publicPage, for the /for-* segment pages which take a
// `segment` prop instead of rendering standalone.
const publicSegmentPage = (segment: SegmentKey) => (
    <Suspense fallback={null}>
        <GenosSegmentPage segment={segment} />
    </Suspense>
);

const tree = (
    <Router>
        <AnalyticsRouteGate />
        {/* The phone app sends its one web view from page to page (MIP-3847). */}
        {hasApp() && <KeptPage />}
        <LangPathRoutes>
            {/* Public company / marketing page. Fully isolated from the auth
                stack: no AuthProvider, no guards, no redirects. */}
            <Route element={<RootGate>{publicPage(GenosLandingPage)}</RootGate>} path="/" />
            <Route element={publicPage(GenosLandingPage)} path="/home" />

            {/* Audience-specific landing pages linked from /home's route
                cards. Same isolation as /home: no auth stack, own bespoke
                ja/en toggle (see src/lp/segments). */}
            <Route element={publicSegmentPage("research")} path="/for-research" />
            <Route element={publicSegmentPage("teams")} path="/for-teams" />
            <Route element={publicSegmentPage("projects")} path="/for-projects" />
            <Route element={publicSegmentPage("students")} path="/for-students" />

            {/* Public product guide (features, how-to, shortcuts). Linked from
                the landing page and, like /home, fully isolated from the auth
                stack: it renders its own I18nProvider internally. */}
            <Route element={publicPage(GenosFeaturesPage)} path="/features-guide" />

            {/* Public demo walkthrough (how to sign in as a demo user, what
                the sample workspace contains, and copy-paste Spotlight
                prompts). Same isolation as /features-guide: renders its own
                I18nProvider internally, no auth stack. */}
            <Route element={publicPage(GenosDemoPage)} path="/demo-guide" />

            {/* Public pricing / plans comparison. Reachable from the landing
                page without signing in: renders its own I18nProvider and reads
                the public billing/plans endpoint (no auth stack, no guards). */}
            <Route element={publicPage(GenosPlansPage)} path="/plans" />

            {/* The Mac app (MIP-3503). Only when its switch is on: off, the address is unknown. */}
            {DESKTOP_DOWNLOAD_ON && (
                <Route element={publicPage(GenosDownloadPage)} path="/download" />
            )}

            {/* English marketing / engineering blog. Snapshots live under
                src/lp/blog/; sync from genos-docs/marketing via blog:sync.
                Japanese platform drafts are intentionally not published here. */}
            <Route element={publicPage(GenosBlogPage)} path="/blog" />
            <Route element={publicPage(GenosBlogArticlePage)} path="/blog/:slug" />

            {/* 特定商取引法に基づく表記 — the legal disclosure Japanese law
                requires of paid online services, incl. the cancellation /
                refund policy the Stripe portal and checkout link to. Static
                legal text (ja + en summary), so no I18nProvider. */}
            <Route element={publicPage(GenosLegalPage)} path="/legal" />

            {/* プライバシーポリシー — same conventions as /legal (static
                ja + en legal text, no I18nProvider). Linked from the Stripe
                customer portal's privacy link and the landing footer. */}
            <Route element={publicPage(GenosDevelopersPage)} path="/developers" />
            <Route element={publicPage(GenosPrivacyPage)} path="/privacy" />
            <Route element={publicPage(GenosSubprocessorsPage)} path="/subprocessors" />
            <Route element={publicPage(GenosCookiesPage)} path="/cookies" />

            {/* 利用規約 — the public Terms of Service (interim v1, MIP-1843). */}
            <Route element={publicPage(GenosTermsPage)} path="/terms" />
            {/* The community rules: part of the terms, in plain words (MIP-3634). */}
            <Route element={publicPage(GenosCommunityRulesPage)} path="/community-rules" />

            {/* Contact form (MIP-1261): mailed to support, not stored. ?topic=enterprise is the Enterprise variant. */}
            <Route element={publicPage(GenosContactPage)} path="/contact" />

            {/* Support — how to reach us and how to disconnect a connected AI
                app. Public and auth-free like /legal and /privacy; holds its
                own ja + en copy. */}
            <Route element={publicPage(GenosSupportPage)} path="/support" />

            {/* Moving into Genos (MIP-1260): what imports today and what does not. Public, like /docs. */}
            <Route element={publicPage(GenosMigratePage)} path="/migrate" />
            <Route element={publicPage(GenosIntegrationsPage)} path="/integrations" />
            <Route element={publicPage(GenosUseCasesPage)} path="/use-cases" />
            <Route element={publicPage(GenosAboutPage)} path="/about" />
            <Route element={publicPage(GenosComparePage)} path="/compare" />
            <Route element={publicPage(GenosSecurityPage)} path="/security" />
            {/* Accessibility statement and supported browsers (MIP-1265). */}
            <Route element={publicPage(GenosAccessibilityPage)} path="/accessibility" />
            {/* Changelog, public roadmap and RSS (MIP-1257). changelog.rss is a build asset. */}
            <Route element={publicPage(GenosChangelogPage)} path="/changelog" />

            {/* The manual hub (MIP-1259, MIP-2331): search and every topic. Public, like /support. */}
            <Route element={publicPage(GenosDocsPage)} path="/docs" />
            {/* Genos with Claude, step by step (MIP-2692). A page of its own, not a manual topic. */}
            <Route element={publicPage(GenosQuickStartPage)} path="/docs/quick-start" />
            {/* One manual topic (MIP-2331), rendered from src/manual/manual.<lang>.json. */}
            <Route element={publicPage(GenosDocsPage)} path="/docs/:topic" />

            {hasApp() && <Route element={<WebPartEntry />} path={`${WEB_PART_PREFIX}/*`} />}

            {/* All routes that need authentication context. */}
            <Route element={<AuthLayout />}>
                {/* AuthShell owns the visual chrome (theme + i18n providers,
                    gradient background, AdminHeader, footer) shared by every
                    admin-auth route. Mounted once so switching between
                    /signin, /signup, /jointeam, etc. only swaps the inner
                    column — no provider re-init, no header flash.

                    `/workspace/*` is intentionally NOT under AuthShell:
                    App.tsx still owns its own CssVarsProvider / I18nProvider.
                    Lifting those is a separate, bigger refactor. */}
                <Route element={<AuthShell />}>
                    {/* Guest-only routes (redirect to last workspace /
                        Genos home if already logged in; /jointeam only
                        when the user has no team yet) */}
                    <Route element={<GuestGuard />}>
                        <Route element={<SignUpForm />} path="/signup" />
                        <Route element={<SignInForm />} path="/signin" />
                        <Route element={<ResetPasswordForm />} path="/reset-password" />
                    </Route>

                    {/* OAuth bounce — not auth-guarded. Reached by both
                        signed-out users (login intent: the page reads
                        the JWT from the URL hash and finishes sign-in)
                        and signed-in users (failure paths only — connect
                        successes go straight to the next route). */}
                    {OAUTH_INTEGRATIONS_ENABLED && (
                        <Route element={<OAuthSuccessHandler />} path="/oauth/success" />
                    )}

                    {/* An AI app (Claude, ChatGPT…) asks for access: the API sends the
                        browser here. Outside both guards on purpose: a signed-out
                        visitor is sent to sign in and brought back with the query
                        intact (utils/pendingReturn), which neither guard does. */}
                    <Route element={<OAuthConsentPage />} path="/oauth/consent" />

                    {/* A Google / GitHub sign-in started in a Genos app comes back here to
                        ask before it returns to the app (MIP-3495). No guard: it neither
                        needs nor changes the session of this browser. */}
                    <Route element={<AppReturnPage />} path="/oauth/app" />
                    <Route element={<AppReturnPage />} path="/oauth/app/return" />

                    {/* Email verification — outside guards because the user
                        is not signed in yet. After verifying they're sent
                        to /signin to authenticate. */}
                    <Route element={<VerifyEmailHandler />} path="/verify-email" />

                    {/* Invite acceptance — outside BOTH guards because the
                        visitor may be logged in OR not. The signup/signin
                        branch happens inside the handler based on the
                        preview response, never a blind redirect (GuestGuard
                        would bounce a logged-in visitor). */}
                    <Route element={<AcceptInviteHandler />} path="/accept-invite" />

                    {/* JoinTeam is auth-guarded but shares the same chrome
                        as the sign-in cluster, so it lives under AuthShell. */}
                    <Route element={<AuthGuard />}>
                        <Route element={<JoinTeam />} path="/jointeam" />
                    </Route>
                </Route>

                {/* Workspace is outside AuthShell — App.tsx renders its own
                    providers and full-screen layout. */}
                <Route element={<AuthGuard />}>
                    {/* Leaving and deleting, for who is in no team too (MIP-4165). */}
                    <Route element={<AccountPage />} path={ACCOUNT_PAGE} />
                    {/* The first steps of a new person (MIP-4187), with their own chrome.
                        Signed in only: not one of the `publicPage` ones. */}
                    <Route
                        path="/first-steps"
                        element={
                            <Suspense fallback={null}>
                                <FirstStepsPage />
                            </Suspense>
                        }
                    />
                    {/* A linked browser may hand the address to the Mac app first; the
                        workspace is then not loaded (MIP-3779). */}
                    <Route
                        path="/workspace/*"
                        element={
                            <OpenInAppGate>
                                <App />
                            </OpenInAppGate>
                        }
                    />
                </Route>

                {/* Catch-all 404. Lives inside the auth layout because
                    PageNotFound uses useNavigate, but it doesn't read auth
                    state itself. */}
                <Route element={<PageNotFound />} path="*" />
            </Route>
        </LangPathRoutes>
    </Router>
);

/**
 * The served HTML already carries the page's own head (MIP-1988, written by
 * scripts/lpSeo.ts). `useDocumentMeta` puts a head back to what it found when a
 * page unmounts, which would be THAT page's head: leaving /plans for the sign-in
 * form would keep /plans' canonical. So the tags written for crawlers are removed
 * before the app renders and the hook sets (and removes) its own, as it always has.
 */
const dropPrerenderedHead = () => {
    document.head.querySelectorAll(`[${PRERENDER_ATTR}]`).forEach((node) => {
        if (node.tagName === "TITLE") {
            node.textContent = "Genos";
            node.removeAttribute(PRERENDER_ATTR);
        } else node.remove();
    });
};

const mount = () => {
    dropPrerenderedHead();
    // Only the phone app asks for a text size; in a browser this does nothing.
    followPhoneTextSize();
    createRoot(document.getElementById("root")!).render(tree);
    // Print the host after every external link in an editor, wherever BlockNote
    // renders one (MIP-737). Started once, with the tree, and never stopped: it
    // lives as long as the page.
    startLabellingExternalLinks();
    preloadJoinTeamLater(window.location.pathname);
};

// Gate the mount on the initial locale's catalog.
//
// The six non-English catalogs are lazy-loaded (`i18n/localeLoaders.ts`).
// Two things depend on one being resolved before any app code runs:
// `getMessages()` is synchronous and read by ~30 service modules, and a
// render-first approach would show every non-English user a frame of
// English before flipping.
//
// English needs no fetch, so English users mount synchronously exactly as
// before — no added latency, not even a microtask. `bootI18n` swallows and
// logs its own failures; the `.catch` here is a belt-and-braces guarantee
// that a broken catalog chunk can never leave a white screen. It swallows
// rather than mounting, so `.then(mount)` runs exactly once either way.
const initialLocale = resolveInitialLocale();

// Write <html lang>/<html dir> BEFORE the mount, not just from
// `I18nProvider`'s effect.
//
// `index.html` ships a hard-coded `lang="en"`, and this is a pure
// client-rendered SPA — one `index.html`, no prerender step — so that
// attribute is what every request receives. Until React mounted, a
// Japanese or Arabic user's document claimed to be English: a screen
// reader starting to read immediately used an English voice, and an
// Arabic user got a left-to-right document. For a non-English locale the
// mount is gated on a catalog fetch below, so that window is a network
// round-trip, not a frame.
//
// Placed before the branch so it covers English too — an English user who
// had previously switched away and back still lands on a document whose
// attributes match, rather than inheriting whatever the last locale set.
applyDocumentLocale(initialLocale);

// On a Japanese address of a public page the locale is not the person's own (MIP-4080). Their
// catalog is fetched too, without waiting, so the app they may go on to opens in it.
const ownLocale = resolveOwnLocale();
if (ownLocale !== initialLocale) void loadLocale(ownLocale);

// An address that opens on one of the screens in `authScreens` waits for that screen's code too,
// behind the boot splash, so it still draws in one step.
const firstScreen = preloadAuthScreen(window.location.pathname);

if (initialLocale === "en") {
    if (firstScreen) void firstScreen.then(mount);
    else mount();
} else {
    void Promise.all([bootI18n(initialLocale).catch(() => {}), firstScreen]).then(mount);
}
