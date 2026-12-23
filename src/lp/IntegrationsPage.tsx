import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { mcpCoreUrl, mcpServerUrl } from "../utils/mcpConnect";
import { INTEGRATIONS_COPY, type Integration, type IntegrationsCopy } from "./copy/integrations";
import { Clip } from "./kit/Clip";
import { LpShell } from "./kit/LpShell";
import type { Lang } from "./lpLang";
import { INTEGRATIONS_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/integrations` (MIP-1253): what Genos connects to today, how to connect each one, and what is
 * planned. Public and auth-free, like /migrate and /developers.
 *
 * Copy is in `copy/integrations.ts`; every claim there is checked against code or a document in the
 * findings note on MIP-1253. Inline markup: **bold**, `code`, [label](/path), [label](/path#anchor) or [label](https://…) for another site.
 * `{mcp}` and `{mcpKey}` become the live MCP addresses, built by the same functions as /developers
 * and Settings, so they cannot drift. The `TODO(copy)` markers are for Ken's review and never shown.
 */

const API_BASE = import.meta.env.VITE_DJANGO_URL || "https://api.genosai.dev";
const MCP_ADDRESS = mcpCoreUrl(API_BASE);
const MCP_KEY_ADDRESS = `${mcpServerUrl(API_BASE)}?team_id=<your team's id>`;

/** Same markup as MigratePage's renderer; one copy per page until all are merged, then one shared module. */
const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/;

const stripTodo = (text: string): string => text.replace(/\s*TODO\(copy\):[^\n]*$/u, "");

const fill = (text: string): string =>
    text.replace("{mcpKey}", MCP_KEY_ADDRESS).replace("{mcp}", MCP_ADDRESS);

function Inline({ text }: { text: string }): ReactNode {
    return (
        <>
            {fill(stripTodo(text))
                .split(TOKEN)
                .map((part, i) => {
                    if (part === "") return null;
                    if (part.startsWith("**") && part.endsWith("**")) {
                        return <b key={i}>{part.slice(2, -2)}</b>;
                    }
                    if (part.startsWith("`") && part.endsWith("`")) {
                        return (
                            <code key={i} translate="no">
                                {part.slice(1, -1)}
                            </code>
                        );
                    }
                    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
                    if (link) {
                        const [, label, href] = link;
                        // An address outside Genos (Claude's directory) is a plain link in a new tab.
                        return /^https:\/\//.test(href) ? (
                            <a key={i} href={href} rel="noopener noreferrer" target="_blank">
                                {label}
                            </a>
                        ) : (
                            <Link key={i} to={href}>
                                {label}
                            </Link>
                        );
                    }
                    return <Fragment key={i}>{part}</Fragment>;
                })}
        </>
    );
}

function Entry({ item, c, lang }: { item: Integration; c: IntegrationsCopy; lang: Lang }) {
    return (
        <section id={item.id}>
            <h2>{item.name}</h2>
            <p>
                <span
                    className={`lp-badge ${item.status === "live" ? "lp-badge--success" : "lp-badge--coming"}`}
                >
                    {c.statusLabel[item.status]}
                </span>
            </p>
            <p>
                <Inline text={item.summary} />
            </p>
            {item.id === "claude" && (
                <Clip
                    lang={lang}
                    name="claude-one-request"
                    sizes="(max-width: 840px) 100vw, 792px"
                />
            )}
            {item.steps && (
                <ol>
                    {item.steps.map((s) => (
                        <li key={s}>
                            <Inline text={s} />
                        </li>
                    ))}
                </ol>
            )}
            {item.facts && (
                <ul>
                    {item.facts.map((s) => (
                        <li key={s}>
                            <Inline text={s} />
                        </li>
                    ))}
                </ul>
            )}
            <ul>
                {item.links.map((l) => (
                    <li key={l.to + l.label}>
                        <Link to={l.to}>{l.label}</Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function IntegrationsBody({ lang }: { lang: Lang }) {
    const c = INTEGRATIONS_COPY[lang];
    useDocumentMeta({ ...INTEGRATIONS_META[lang], lang });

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

            <div className="lp-container lp-container--narrow lp-pagebody">
                <article className="lp-prose">
                    {c.items.map((item) => (
                        <Entry key={item.id} c={c} item={item} lang={lang} />
                    ))}

                    <section id="import">
                        <h2>{c.importHeading}</h2>
                        <p>
                            <Inline text={c.importBody} />
                        </p>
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

export default function IntegrationsPage() {
    return <LpShell active={null}>{({ lang }) => <IntegrationsBody lang={lang} />}</LpShell>;
}
