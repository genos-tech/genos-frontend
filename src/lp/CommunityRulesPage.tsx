import { Link } from "react-router-dom";

import {
    COMMUNITY_RULES_EN,
    COMMUNITY_RULES_JA,
    type CommunityRulesText,
} from "./communityRulesContent";
import { CONTACT_EMAIL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { COMMUNITY_RULES_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

const Rules = ({ text, lang }: { text: CommunityRulesText; lang: "ja" | "en" }) => (
    <section className="lp-pagesection" data-testid={`community-rules-${lang}`} lang={lang}>
        {lang === "en" && <h2>{text.title}</h2>}
        <p>{text.intro}</p>
        {/* The Japanese part stands right under the h1, the English one under its own h2. */}
        <h3 aria-level={lang === "ja" ? 2 : 3}>{text.dontHeading}</h3>
        <ul>
            {text.dont.map((rule) => (
                <li key={rule}>{rule}</li>
            ))}
        </ul>
        <p>{text.ai}</p>
        {text.after.map(({ start, text: rest }) => {
            const [before, after] = rest.split("{email}");
            return (
                <p key={start}>
                    <b>{start}</b> {before}
                    {after !== undefined && (
                        <>
                            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                            {after}
                        </>
                    )}
                </p>
            );
        })}
    </section>
);

/**
 * `/community-rules`: what is not allowed in Genos, in plain words (MIP-3634). Part of the terms, so
 * it is laid out like them: Japanese first, which counts, then English, and not in the app's i18n.
 */
export default function CommunityRulesPage() {
    useDocumentMeta(COMMUNITY_RULES_META);
    return (
        <LpShell active={null}>
            {() => (
                <>
                    <header className="lp-pagehead">
                        <div className="lp-container lp-container--narrow lp-stack-s">
                            <h1 className="lp-title" lang="ja">
                                {COMMUNITY_RULES_JA.title}
                            </h1>
                            <p className="lp-body" lang="en">
                                {COMMUNITY_RULES_EN.title}
                            </p>
                            <p className="lp-small" lang="ja">
                                {COMMUNITY_RULES_JA.inForce}
                            </p>
                            <p className="lp-small" lang="en">
                                {COMMUNITY_RULES_EN.inForce}
                            </p>
                        </div>
                    </header>
                    <div className="lp-container lp-container--narrow lp-pagebody">
                        <article className="lp-prose">
                            <Rules lang="ja" text={COMMUNITY_RULES_JA} />
                            <Rules lang="en" text={COMMUNITY_RULES_EN} />
                            <p className="lp-small">
                                <Link to="/terms#article-4">利用規約 / Terms of Service</Link>
                                <span className="lp-sep">·</span>
                                <Link to="/privacy">プライバシーポリシー / Privacy Policy</Link>
                            </p>
                        </article>
                    </div>
                </>
            )}
        </LpShell>
    );
}
