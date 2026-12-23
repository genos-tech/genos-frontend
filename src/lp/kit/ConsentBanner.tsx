import { forwardRef } from "react";
import { Link } from "react-router-dom";

import type { ConsentChoice } from "../../services/marketingConsent";
import type { Lang } from "../lpLang";

// Banner wording: confirmed by Ken on 2026-11-22 (MIP-1800); the sentences after "If you reject"
// changed with his yes on 2026-12-23 (MIP-3441). Keep the claim in step with the privacy page:
// what is counted, that analytics needs a cookie and browser storage, that "Reject" stores only
// the choice and sends nothing to analytics, and that the server still counts tagged visits.
const BANNER = {
    ja: {
        region: "Cookie と分析の同意",
        text: "同意いただいた場合のみ、分析用の Cookie とブラウザのストレージを使い、このサイトでのページの閲覧、ボタンのクリック、サインアップ、アクセス元を集計して、Genos を試していただくうえで役立つ内容を調べます。拒否した場合は、分析用の Cookie やストレージは使わず、分析サービスへお客様の情報を送信することもありません。保存するのは選択内容のみです。なお、どちらの場合も、当社のサーバーは、個人を特定しない形でアクセス数（当社のどのリンクからのアクセスかを含みます）を数えます。",
        accept: "同意する",
        reject: "拒否する",
        privacy: "プライバシーポリシー",
    },
    en: {
        region: "Cookie and analytics consent",
        text: "If you accept, we use an analytics cookie and browser storage to count page views, button clicks, sign-ups and where visitors come from on this site, to learn what helps people try Genos. If you reject, no analytics cookie or storage is used and nothing about you is sent to our analytics provider; only your choice is remembered. Either way, our server counts visits, including which of our links brought them, without identifying anyone.",
        accept: "Accept",
        reject: "Reject",
        privacy: "Privacy policy",
    },
} as const;

/**
 * The consent banner of the marketing pages (MIP-1778). A plain region in the page flow, above
 * the header, not a dialog: nothing is covered (the hero's buttons stay where they are), there
 * is no focus trap and no autofocus, and a keyboard user reaches it right after the skip link.
 * "Accept" and "Reject" are the same component with the same class, so they are the same size
 * and weight. The choice is applied by the caller (`services/marketingConsent`).
 */
export const ConsentBanner = forwardRef<
    HTMLElement,
    { lang: Lang; onChoose: (choice: ConsentChoice) => void }
>(function ConsentBanner({ lang, onChoose }, ref) {
    const t = BANNER[lang];
    return (
        <section ref={ref} aria-label={t.region} className="lp-consent" tabIndex={-1}>
            <div className="lp-container lp-consent__row">
                <p className="lp-consent__text">
                    {t.text}{" "}
                    <Link className="lp-consent__link" to="/privacy">
                        {t.privacy}
                    </Link>
                </p>
                <div className="lp-consent__actions">
                    <button
                        className="lp-btn lp-btn--secondary"
                        type="button"
                        onClick={() => onChoose("accepted")}
                    >
                        {t.accept}
                    </button>
                    <button
                        className="lp-btn lp-btn--secondary"
                        type="button"
                        onClick={() => onChoose("rejected")}
                    >
                        {t.reject}
                    </button>
                </div>
            </div>
        </section>
    );
});
