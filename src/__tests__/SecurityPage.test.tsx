/**
 * `/security` and `/.well-known/security.txt` (MIP-1248).
 *
 * Pins: both languages carry the same sections in the same order; the report address is the support
 * mailbox; security.txt names that contact and an expiry; and the statements that a personal-data
 * review found contradicted stay out of the copy (note 194 on MIP-1780).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { SECURITY_COPY } from "../lp/copy/security";
import SecurityPage from "../lp/SecurityPage";

const root = resolve(__dirname, "../..");

describe("SecurityPage copy", () => {
    it("has the same sections, in the same order, in ja and en", () => {
        expect(SECURITY_COPY.ja.sections.map((s) => s.id)).toEqual(
            SECURITY_COPY.en.sections.map((s) => s.id)
        );
        expect(SECURITY_COPY.en.sections.length).toBeGreaterThanOrEqual(7);
    });

    it("does not repeat the statements the personal-data review contradicts", () => {
        const all = JSON.stringify(SECURITY_COPY);
        expect(all).not.toMatch(/Work you did with teammates/);
        expect(all).not.toMatch(/name, email and profile are anonymi[sz]ed/);
        expect(all).not.toMatch(/Teams where you were the last member/);
        expect(all).not.toMatch(/connections are removed/);
        expect(all).not.toMatch(/business-tier/i);
        expect(all).not.toMatch(/do not train/i);
        expect(all).not.toMatch(/secretary/i);
        expect(all).not.toContain("秘書");
    });

    it("never states facts that only the operator can confirm", () => {
        const all = JSON.stringify(SECURITY_COPY);
        expect(all).not.toMatch(/retention|retain for/i);
        // Not yet answered by Ken (MIP-1861): no time promise, no rotation, no off-Railway copy, no promotion code.
        expect(all).not.toMatch(/within \d+ ?(hours?|days?)|\b72\b|72 ?時間/i);
        expect(all).not.toMatch(
            /(secret|key|credential)s? rotation|rotate (our|the) (secret|key)|ローテーション|promotion code|プロモーションコード/i
        );
        expect(all).not.toMatch(/off-?site|outside Railway|Railway の外/i);
        expect(all).not.toMatch(/bank-level|military-grade|銀行レベル|軍事/i);
        expect(all).not.toMatch(/use only Genos|only Genos|Genos だけ/i);
    });
});

/**
 * MIP-1861: the sentences Ken confirmed (notes 464 and 613). Each is pinned to the section it belongs in, in both
 * languages, and the ones that could be misread are pinned to what they may and may not say.
 */
describe("SecurityPage confirmed facts (MIP-1861)", () => {
    const section = (lang: "en" | "ja", id: string) =>
        SECURITY_COPY[lang].sections.find((s) => s.id === id)?.body.join("\n") ?? "";

    it("states backups only for the uploads volume, daily and weekly, with no period", () => {
        for (const lang of ["en", "ja"] as const) {
            for (const s of SECURITY_COPY[lang].sections) {
                const text = s.body.join("\n");
                if (/backup|バックアップ/i.test(text)) expect(s.id).toBe("where");
            }
        }
        expect(section("en", "where")).toMatch(/volume that Railway backs up daily and weekly/);
        expect(section("ja", "where")).toMatch(/毎日および毎週バックアップ/);
        // The database is not claimed here: nothing in config proves its schedule.
        expect(section("en", "where")).not.toMatch(/database.*backup|backup.*database/i);
    });

    it("says the web API and jobs are in Singapore, but AI requests use Google's global endpoint", () => {
        expect(section("en", "where")).toMatch(/web API and its scheduled jobs run in Singapore/);
        expect(section("en", "ai")).toMatch(/global endpoint/);
        expect(section("en", "ai")).toMatch(/not tied to Singapore/);
        expect(section("ja", "ai")).toMatch(/グローバルエンドポイント/);
        // It never claims the database or all data is in Singapore.
        expect(JSON.stringify(SECURITY_COPY)).not.toMatch(
            /all (of )?your data (is|stays) in Singapore|すべてのデータ.{0,10}シンガポール/
        );
    });

    it("says analytics run on the US cloud and only after consent", () => {
        expect(section("en", "where")).toMatch(/If you accept analytics.*United States/);
        expect(section("ja", "where")).toMatch(/同意.*米国/);
    });

    it("attributes the no-training statement to Google and says Genos itself trains nothing", () => {
        for (const lang of ["en", "ja"] as const) {
            const ai = section(lang, "ai");
            expect(ai).toMatch(/Google/);
            expect(ai).toMatch(lang === "en" ? /Genos itself does not train/ : /Genos 自体は/);
        }
        expect(section("en", "ai")).toMatch(
            /Google states that it won't use customer data to train/
        );
        // No other section may talk about training.
        for (const s of SECURITY_COPY.en.sections) {
            if (s.id !== "ai") expect(s.body.join(" ")).not.toMatch(/\btrain/i);
        }
        // No vendor retention period is promised: Google's page states none.
        expect(section("en", "ai")).not.toMatch(/30 days|up to \d+ days/);
    });
});

/**
 * MIP-2284 (Ken, 2026-11-24: no paid certification now). The page may say what Railway, the host, states
 * about itself, and that Genos follows public guidance. It must never say or imply that Genos is certified,
 * compliant or audited. These pins replace the earlier "no SOC 2, no certification words" pin: the words may
 * now appear, but only where they are attributed to Railway or denied for Genos.
 */
describe("SecurityPage certification wording (MIP-2284)", () => {
    const paragraphs = (lang: "en" | "ja") =>
        SECURITY_COPY[lang].sections.flatMap((s) => s.body.map((text) => ({ id: s.id, text })));

    it("keeps SOC 2, SOC 3 and AES-256 sentences to the hosting section and names Railway in them", () => {
        for (const lang of ["en", "ja"] as const) {
            for (const { id, text } of paragraphs(lang)) {
                if (/SOC ?[23]|AES-256/.test(text)) {
                    expect(id).toBe("where");
                    expect(text).toMatch(/Railway/);
                }
            }
        }
    });

    it("never says or implies that Genos is certified, compliant, audited or at an ASVS level", () => {
        // Only these denials may contain the forbidden words; they are cut out before the scan.
        const denials = [
            "Genos itself holds no certification",
            "has not been assessed or certified against any of it",
            "Genos 自体は認証を取得していません",
            "評価や認証を受けていません",
        ];
        let all = JSON.stringify(SECURITY_COPY);
        for (const denial of denials) {
            expect(all).toContain(denial);
            all = all.split(denial).join("");
        }
        expect(all).not.toMatch(/ISO ?\/?(IEC )?27001/i);
        expect(all).not.toMatch(
            /certif|\baudited\b|compliant|conform|accredit|approved by|level [123]\b|ASVS L[123]/i
        );
        expect(all).not.toMatch(/認定|認証|監査済|取得済|取得しました|準拠|適合|レベル ?[123]/);
    });

    it("says in both languages that Genos holds no certification, in the hosting paragraph", () => {
        const en = paragraphs("en").find((p) => /SOC ?2/.test(p.text));
        const ja = paragraphs("ja").find((p) => /SOC ?2/.test(p.text));
        expect(en?.text).toMatch(/Genos itself holds no certification/);
        expect(ja?.text).toMatch(/Genos 自体は認証を取得していません/);
    });

    it("keeps the SECURITY ACTION line off the page until Ken has declared (MIP-2284)", () => {
        // Add the line (and flip this pin) in the PR that follows the declaration, with the declaration ID.
        expect(JSON.stringify(SECURITY_COPY)).not.toMatch(/SECURITY ACTION|二つ星|★/);
    });

    it("links only to https sources", () => {
        for (const lang of ["en", "ja"] as const) {
            for (const section of SECURITY_COPY[lang].sections) {
                for (const link of section.links ?? []) {
                    expect(link.href).toMatch(/^https:\/\//);
                }
            }
        }
    });

    it("publishes the five-article basic policy in both languages", () => {
        for (const lang of ["en", "ja"] as const) {
            const policy = SECURITY_COPY[lang].sections.find((s) => s.id === "policy");
            expect(policy).toBeTruthy();
            // An intro paragraph plus five numbered articles, as in IPA's sample.
            const numbers = (policy?.body ?? [])
                .map((p) => /^([1-5])\. /.exec(p)?.[1])
                .filter(Boolean);
            expect(numbers).toEqual(["1", "2", "3", "4", "5"]);
        }
    });
});

describe("SecurityPage", () => {
    it("renders the report address and the first section", () => {
        render(
            <MemoryRouter>
                <SecurityPage />
            </MemoryRouter>
        );
        expect(screen.getByText("Where your data is kept")).toBeTruthy();
        const report = document.querySelector('[data-cta="security_report_email"]');
        expect(report?.getAttribute("href")).toBe(
            "mailto:genos.support@genosai.dev?subject=Security"
        );
    });
});

describe("/.well-known/security.txt", () => {
    const text = readFileSync(resolve(root, "public/.well-known/security.txt"), "utf8");

    it("names the support mailbox as the contact", () => {
        expect(text).toMatch(/^Contact: mailto:genos\.support@genosai\.dev$/m);
    });

    it("expires 30 to 366 days ahead, so renewal fails early and visibly (MIP-1900)", () => {
        const expires = /^Expires: (.+)$/m.exec(text)?.[1];
        expect(expires).toBeTruthy();
        const days = (Date.parse(expires ?? "") - Date.now()) / 86_400_000;
        expect(days).toBeGreaterThan(30);
        expect(days).toBeLessThanOrEqual(366);
    });

    it("has the canonical location", () => {
        expect(text).toMatch(/^Canonical: https:\/\/genosai\.dev\/\.well-known\/security\.txt$/m);
    });
});

describe("/security copy claims the code backs (MIP-1900)", () => {
    it("has no billing-email, short-lived token or security-team claim", () => {
        expect(JSON.stringify(SECURITY_COPY)).not.toMatch(
            /team billing|チームの請求|short-lived|security team|セキュリティ担当/
        );
    });
});

describe("/security token lifetimes are the API's (MIP-3546)", () => {
    it.each([
        ["en", "an access token valid for 30 minutes and a refresh token (7 days)"],
        ["ja", "30 分間有効のアクセストークンと、使うたびに更新される 7 日間有効の"],
    ] as const)("says 30 minutes and 7 days in %s", (lang, words) => {
        const all = JSON.stringify(SECURITY_COPY[lang]);
        expect(all).toContain(words);
        expect(all).not.toMatch(/24 hours|24 時間/);
    });
});

/** MIP-3546: the phone app's sign-in, as `services/app_sessions.py` of genos-api sets it. */
describe("SecurityPage phone app sign-in (MIP-3546)", () => {
    const passwords = (lang: "en" | "ja") =>
        SECURITY_COPY[lang].sections.find((s) => s.id === "passwords")?.body ?? [];

    it("says how long a phone stays signed in and where to sign it out, in en and ja", () => {
        expect(passwords("en")).toContain(
            "The phone app stays signed in for up to 30 days without use, 180 days at most. You can sign a phone out in Settings > Security."
        );
        expect(passwords("ja").join("\n")).toMatch(
            /スマートフォンアプリ.*30 日.*180 日.*「設定 > セキュリティ」でサインアウト/
        );
    });
});
