/**
 * The text of the home page as plain HTML, for the served copy of `/` and `/home` (MIP-3426).
 *
 * A reader that does not run JavaScript got the head and an empty body. This writes the page's
 * own words into `#root`: every string comes from `HOME_COPY`, in the order `LandingPage` shows
 * them, with the same "planned" label. Nothing here is a second copy to keep true.
 *
 * Unlike a blog post it stays behind the boot splash (`behindSplash`): see `injectBody`.
 *
 * Imported by the build (scripts/lpSeo.ts) and tests only, never by the app (`react-dom/server`).
 */
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HOME_COPY } from "../copy/home";
import type { StaticBody } from "./blogBody";
import type { SeoLang } from "./head";

const list = (items: readonly ReactNode[]) =>
    h("ul", null, ...items.map((item, i) => h("li", { key: i }, item)));

const section = (title: string, ...children: ReactNode[]) =>
    h("section", null, h("h2", null, title), ...children);

const p = (text: ReactNode) => h("p", null, text);

/** `Title: body`, the title bold: a step or an audience row. */
const lead = (title: string, body: string) => [h("strong", { key: "t" }, title), " ", body];

export const homeBody = (lang: SeoLang): StaticBody => {
    const t = HOME_COPY[lang];
    const link = (path: string, text: string) =>
        h("a", { href: lang === "ja" ? `/ja${path}` : path }, text);

    const page = h(
        "main",
        { lang },
        h("h1", null, t.hero.title),
        p(t.hero.sub),
        // Sign-up is a page of the app, not of the site: no `/ja` in front of it.
        p(h("a", { href: lang === "ja" ? "/signup?lang=ja" : "/signup" }, t.hero.primary)),
        // No price and no free month here: only the server knows whether the offer is on.
        p(t.hero.note),
        p(t.hero.tested),
        section(
            t.how.title,
            list(t.how.steps.map((s) => lead(s.title, s.body))),
            p([t.how.plan, " ", h("span", { key: "l" }, link("/docs/quick-start", t.how.link))])
        ),
        ...t.pillars.map((s) => section(s.title, p(s.body))),
        section(t.record.title, list(t.record.points.map((s) => lead(s.lead, s.text)))),
        section(t.team.title, p(t.team.body)),
        p([t.also.text, " ", h("span", { key: "l" }, link("/features-guide", t.also.link))]),
        section(
            t.questions.title,
            ...t.questions.items.map((item) =>
                h("div", { key: item.q }, h("h3", null, item.q), p(item.a))
            ),
            p(link("/plans", t.questions.plans)),
            p(`${t.integrations.label}: ${t.integrations.items.join(", ")}`)
        ),
        section(
            t.audiences.title,
            list(
                t.audiences.items.map((a) => [
                    h("span", { key: "l" }, link(a.to, a.title)),
                    " ",
                    a.body,
                ])
            )
        )
    );
    return { body: renderToStaticMarkup(page), behindSplash: true };
};
