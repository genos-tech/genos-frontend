import { Download } from "lucide-react";
import { Link } from "react-router-dom";

import { DOWNLOAD_COPY } from "./copy/download";
import { LpShell } from "./kit/LpShell";
import type { Lang } from "./lpLang";
import { IOS_APP_URL } from "./seo/iosApp";
import { DOWNLOAD_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/download` — the Mac app (MIP-3503). Public and auth-free, the same shell and ja/en toggle as
 * `/support`. Registered only when its switch is on (`seo/desktopDownload.ts`).
 *
 * The two links are on this site: `scripts/serve-spa.mjs` sends them on to the files of the
 * latest release, so where the files are kept can change without a new page or a new app.
 */

function DownloadBody({ lang }: { lang: Lang }) {
    const c = DOWNLOAD_COPY[lang];
    useDocumentMeta({ ...DOWNLOAD_META[lang], lang });

    return (
        <>
            <header className="lp-pagehead">
                <div className="lp-container lp-container--narrow lp-stack-s">
                    <h1 className="lp-title">{c.title}</h1>
                    <p className="lp-body">{c.lead}</p>
                    <div className="lp-actions">
                        <a
                            className="lp-btn lp-btn--primary"
                            data-cta="download_mac_apple_silicon"
                            href="/desktop/Genos-mac-arm64.dmg"
                        >
                            <Download size={16} aria-hidden />
                            {c.appleSilicon}
                        </a>
                        <a
                            className="lp-btn lp-btn--secondary"
                            data-cta="download_mac_intel"
                            href="/desktop/Genos-mac-x64.dmg"
                        >
                            <Download size={16} aria-hidden />
                            {c.intel}
                        </a>
                    </div>
                    <p className="lp-small">{c.requirement}</p>
                    {IOS_APP_URL && (
                        <p className="lp-small">
                            <a
                                className="lp-link"
                                data-cta="download_app_store"
                                href={IOS_APP_URL}
                            >
                                {c.iphone}
                            </a>
                        </p>
                    )}
                </div>
            </header>

            <div className="lp-container lp-container--narrow lp-pagebody">
                <article className="lp-prose">
                    <section>
                        <h2>{c.installTitle}</h2>
                        <ol>
                            {c.steps.map((step) => (
                                <li key={step}>{step}</li>
                            ))}
                        </ol>
                    </section>

                    <section>
                        <h2>{c.whichTitle}</h2>
                        <p>{c.which}</p>
                    </section>

                    <section>
                        <h2>{c.addsTitle}</h2>
                        <ul>
                            {c.adds.map((item) => (
                                <li key={item}>{item}</li>
                            ))}
                        </ul>
                    </section>

                    <section>
                        <h2>{c.updatesTitle}</h2>
                        <p>{c.updates}</p>
                    </section>

                    <section>
                        <h2>{c.moreTitle}</h2>
                        <p>
                            <Link to="/privacy">{c.privacy}</Link>
                            {" · "}
                            <Link to="/support">{c.support}</Link>
                        </p>
                    </section>
                </article>
            </div>
        </>
    );
}

export default function DownloadPage() {
    return <LpShell active={null}>{({ lang }) => <DownloadBody lang={lang} />}</LpShell>;
}
