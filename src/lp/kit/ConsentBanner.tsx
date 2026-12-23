import { forwardRef } from "react";
import { Link } from "react-router-dom";

import type { ConsentChoice } from "../../services/marketingConsent";
import type { Lang } from "../lpLang";

// Banner wording: confirmed by Ken on 2026-11-22 (MIP-1800); the sentences after "If you reject"
// changed with his yes on 2026-12-23 (MIP-3441) and were shortened the same day after he saw them
// on a phone, where the longer text pushed the main button off the screen. The sentences naming what
// is counted after sign-up, and the current "If you reject" sentence: approved by Ken on
// 2026-12-24 (MIP-3333). "Accept" here records consent to those events. Keep the claim in step with the privacy page:
// what is counted, that analytics needs a cookie and browser storage, that "Reject" stores only
// the choice and sends nothing to analytics, and that the server still counts tagged visits.
const BANNER = {
    ja: {
        region: "Cookie と分析の同意",
        text: "同意いただいた場合のみ、分析用の Cookie とブラウザのストレージを使い、このサイトでのページの閲覧、ボタンのクリック、サインアップ、アクセス元を集計して、Genos を試していただくうえで役立つ内容を調べます。サインアップ後は、タスクやノートの作成、メッセージの送信、Genos への質問、AI エージェントの質問への回答、AI アプリの接続も、アカウントに紐づけて数えます。入力した内容は送信されません。拒否した場合、分析用の Cookie とストレージは使いません。いずれの場合も、当社のサーバーは当社のリンクからのアクセス数を、個人を特定せずに数えます。",
        accept: "同意する",
        reject: "拒否する",
        privacy: "プライバシーポリシー",
    },
    en: {
        region: "Cookie and analytics consent",
        text: "If you accept, we use an analytics cookie and browser storage to count page views, button clicks, sign-ups and where visitors come from on this site, to learn what helps people try Genos. After you sign up, we also count when you create a task or note, send a message, ask Genos, answer an AI agent's question or connect an AI app, linked to your account. Nothing you write is sent. If you reject, we use no analytics cookie or storage. Either way, our server counts visits from our links without identifying anyone.",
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
