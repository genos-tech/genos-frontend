/**
 * The text of the home page as plain HTML, for the served copy of `/` and `/home` (MIP-3426).
 *
 * A reader that does not run JavaScript got the head and an empty body. This writes the page's
 * own words into `#root`: every string comes from `HOME_COPY`, in the order `LandingPage` shows
 * them, with the same "planned" and "coming" labels. Nothing here is a second copy to keep true.
 *
 * Unlike a blog post it stays behind the boot splash (`behindSplash`): see `injectBody`.
 *
 * Imported by the build (scripts/lpSeo.ts) and tests only, never by the app (`react-dom/server`).
 */
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HOME_COPY } from "../copy/home";
import { MCP_TOOL_FLOOR } from "../mcpToolFloor";
import type { StaticBody } from "./blogBody";
import type { SeoLang } from "./head";

const list = (items: readonly ReactNode[]) =>
    h("ul", null, ...items.map((item, i) => h("li", { key: i }, item)));

const section = (title: string, ...children: ReactNode[]) =>
    h("section", null, h("h2", null, title), ...children);

const p = (text: ReactNode) => h("p", null, text);

/** `Title: body`, the title bold: a step, a tile or an audience row. */
const lead = (title: string, body: string) => [h("strong", { key: "t" }, title), " ", body];

export const homeBody = (lang: SeoLang): StaticBody => {
    const t = HOME_COPY[lang];
    const link = (path: string, text: string) =>
        h("a", { href: lang === "ja" ? `/ja${path}` : path }, text);
    const works = t.works;

    const page = h(
        "main",
        { lang },
        h("h1", null, t.hero.title),
        ...t.hero.sub.split("\n\n").map((text, i) => h("p", { key: i }, text)),
        p(link("/docs/quick-start", t.hero.primary)),
        p(t.hero.note),
        section(
            t.how.title,
            list(t.how.steps.map((s) => lead(s.title, s.body))),
            p([t.how.plan, " ", h("span", { key: "l" }, link("/docs/quick-start", t.how.link))])
        ),
        section(t.idea.kicker, list(t.idea.tiles.map((s) => lead(s.title, s.body)))),
        section(
            t.record.title,
            p(t.record.sub),
            list(t.record.points.map((s) => lead(s.lead, s.text)))
        ),
        section(t.team.title, p(t.team.body)),
        section(
            works.label,
            list(
                works.agents.map(
                    (a) =>
                        [a.name, a.where && `(${a.where})`].filter(Boolean).join(" ") +
                        `: ${a.state}`
                )
            ),
            p(works.kept),
            p(`${works.also.label}: ${works.also.items.join(", ")}`)
        ),
        section(
            t.questions.title,
            ...t.questions.items.map((item) =>
                h("div", { key: item.q }, h("h3", null, item.q), p(item.a))
            )
        ),
        section(
            t.line.label,
            list(t.line.items.map((item) => lead(`${item.tag}:`, `${item.what} (${item.where})`)))
        ),
        section(
            t.workspace.title,
            p(t.workspace.sub),
            ...t.workspace.tabs.map((tab) =>
                h("div", { key: tab.key }, h("h3", null, tab.title), list(tab.points))
            )
        ),
        section(t.receipts.title, p(t.receipts.sub), list(t.receipts.points)),
        section(
            t.mcp.title,
            p(t.mcp.sub),
            list(t.mcp.points.map((s) => s.replace("{tools}", String(MCP_TOOL_FLOOR)))),
            p(link("/developers", t.mcp.link))
        ),
        section(
            t.secretary.title,
            p(t.secretary.sub),
            list(
                t.secretary.points.map((s) => {
                    const label = [s.plan, s.coming && t.coming].filter(Boolean).join(", ");
                    return label ? `${s.text} (${label})` : s.text;
                })
            ),
            p(t.secretary.privacy)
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
        ),
        section(t.trust.title, list(t.trust.items)),
        section(t.plans.title, p(t.plans.body), p(link("/plans", t.plans.link)))
    );
    return { body: renderToStaticMarkup(page), behindSplash: true };
};
