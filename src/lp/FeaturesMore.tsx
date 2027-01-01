import { ArrowRight, CheckCircle2, FileText, MessageSquareText } from "lucide-react";
import { Link } from "react-router-dom";

import { FEATURES_MORE_COPY, type FeaturesMoreCopy, type LineKind } from "./copy/featuresMore";
import { Clip } from "./kit/Clip";
import type { Lang } from "./lpLang";
import { MCP_TOOL_FLOOR } from "./mcpToolFloor";

/**
 * The blocks that left the home page in MIP-4208, on `/features-guide`: moved, not rewritten. The
 * ids are the ones the home page had (`#decision`, `#workspace`, `#ask`, `#trust`, `#mcp`,
 * `#secretary`), so an old `/home#…` link lands on its block.
 */

const withTools = (text: string) => text.replace("{tools}", String(MCP_TOOL_FLOOR));

function ComingBadge({ label }: { label: string }) {
    return <span className="lp-badge lp-badge--coming">{label}</span>;
}

const LINE_ICON: Record<LineKind, typeof MessageSquareText> = {
    chat: MessageSquareText,
    note: FileText,
    task: CheckCircle2,
};

/** How one decision happened, next to the Genos answer that cites it. */
function DecisionLine({ t, lang }: { t: FeaturesMoreCopy; lang: Lang }) {
    return (
        <section className="lp-section lp-section--subtle" id="decision">
            <div className="lp-container lp-stack-l">
                <h2 className="lp-h2" id="lp-line-label">
                    {t.line.label}
                </h2>
                <div className="lp-hero__stage lp-stage">
                    <ol aria-labelledby="lp-line-label" className="lp-line">
                        {t.line.items.map((item) => {
                            const Icon = LINE_ICON[item.kind];
                            return (
                                <li key={item.kind} className="lp-line__item">
                                    <span className="lp-line__dot" aria-hidden>
                                        <Icon />
                                    </span>
                                    <div className="lp-line__when">{item.tag}</div>
                                    <div className="lp-line__what">{item.what}</div>
                                    <div className="lp-line__where">{item.where}</div>
                                </li>
                            );
                        })}
                    </ol>
                    <Clip
                        lang={lang}
                        name="answer-check"
                        sizes="(max-width: 980px) 100vw, 860px"
                    />
                </div>
            </div>
        </section>
    );
}

/** The links between the three, and what each holds. The films of the three are on the cards above. */
function Workspace({ t }: { t: FeaturesMoreCopy }) {
    return (
        <section className="lp-section" id="workspace">
            <div className="lp-container lp-stack-l">
                <div className="lp-head">
                    <p className="lp-kicker">{t.workspace.kicker}</p>
                    <h2 className="lp-h2">{t.workspace.title}</h2>
                    <p className="lp-lead">{t.workspace.sub}</p>
                </div>
                <div className="lp-how">
                    {t.workspace.groups.map((group) => (
                        <div key={group.key} className="lp-how__step">
                            <h3 className="lp-h3">{group.title}</h3>
                            <ul className="lp-points">
                                {group.points.map((point) => (
                                    <li key={point}>
                                        <CheckCircle2 aria-hidden />
                                        <span>{point}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

function Receipts({ t, lang }: { t: FeaturesMoreCopy; lang: Lang }) {
    return (
        <section className="lp-section lp-section--subtle" id="ask">
            <div className="lp-container lp-split lp-split--flip">
                <div className="lp-stack-m">
                    <p className="lp-kicker">{t.receipts.kicker}</p>
                    <h2 className="lp-h2">{t.receipts.title}</h2>
                    <p className="lp-lead">{t.receipts.sub}</p>
                    <ul className="lp-points">
                        {t.receipts.points.map((point) => (
                            <li key={point}>
                                <CheckCircle2 aria-hidden />
                                <span>{point}</span>
                            </li>
                        ))}
                        <li id="trust">
                            <CheckCircle2 aria-hidden />
                            <span>{t.receipts.connected}</span>
                        </li>
                    </ul>
                </div>
                <Clip lang={lang} name="asks-first" />
            </div>
        </section>
    );
}

function Mcp({ t, lang }: { t: FeaturesMoreCopy; lang: Lang }) {
    return (
        <section className="lp-section" id="mcp">
            <div className="lp-container lp-split">
                <div className="lp-stack-m">
                    <p className="lp-kicker">{t.mcp.kicker}</p>
                    <h2 className="lp-h2">{t.mcp.title}</h2>
                    <p className="lp-lead">{t.mcp.sub}</p>
                    <ul className="lp-points">
                        {t.mcp.points.map((point) => (
                            <li key={point}>
                                <CheckCircle2 aria-hidden />
                                <span>{withTools(point)}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="lp-rows" style={{ marginTop: 28 }}>
                        {t.mcp.clients.map((client) => (
                            <div key={client.name} className="lp-row" style={{ paddingBlock: 14 }}>
                                <strong translate="no">{client.name}</strong>
                                {client.coming ? (
                                    <ComingBadge label={client.state} />
                                ) : (
                                    <span className="lp-badge lp-badge--success">
                                        {client.state}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                    <Link className="lp-link" to="/developers">
                        {t.mcp.link}
                        <ArrowRight size={16} aria-hidden />
                    </Link>
                </div>
                <Clip lang={lang} name="claude-catchup" />
            </div>
        </section>
    );
}

function Secretary({ t, lang }: { t: FeaturesMoreCopy; lang: Lang }) {
    return (
        <section className="lp-section lp-section--subtle" id="secretary">
            <div className="lp-container lp-split lp-split--flip">
                <div className="lp-stack-m">
                    <p className="lp-kicker">{t.secretary.kicker}</p>
                    <h2 className="lp-h2">{t.secretary.title}</h2>
                    <p className="lp-lead">{t.secretary.sub}</p>
                    <ul className="lp-points">
                        {t.secretary.points.map((point) => (
                            <li key={point.text}>
                                <CheckCircle2 aria-hidden />
                                <span>
                                    {point.text} {point.coming && <ComingBadge label={t.coming} />}
                                    {point.plan && <span className="lp-badge">{point.plan}</span>}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <p className="lp-small">{t.secretary.privacy}</p>
                </div>
                <Clip lang={lang} name="day-ready" />
            </div>
        </section>
    );
}

export function FeaturesMore({ lang }: { lang: Lang }) {
    const t = FEATURES_MORE_COPY[lang];
    return (
        <>
            <Workspace t={t} />
            <DecisionLine lang={lang} t={t} />
            <Receipts lang={lang} t={t} />
            <Mcp lang={lang} t={t} />
            <Secretary lang={lang} t={t} />
        </>
    );
}
