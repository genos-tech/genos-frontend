/** `/community-rules`: both languages say the same rules, and every place that names them links there. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { COMMUNITY_RULES_PATH } from "../features/admin/legalPaths";
import { enFull as en } from "../i18n/locales/en/full";
import { ja } from "../i18n/locales/ja";
import { COMMUNITY_RULES_EN, COMMUNITY_RULES_JA } from "../lp/communityRulesContent";
import CommunityRulesPage from "../lp/CommunityRulesPage";
import { CONTACT_EMAIL } from "../lp/kit/links";
import { IN_FORCE_ON_EN, IN_FORCE_ON_JA } from "../lp/reportTextsDates";
import { buildSitemapXml } from "../lp/seo/sitemap";

const show = () =>
    render(
        <MemoryRouter>
            <CommunityRulesPage />
        </MemoryRouter>
    );

describe("the community rules", () => {
    it("have the same rules and parts in Japanese and English", () => {
        expect(COMMUNITY_RULES_EN.dont).toHaveLength(COMMUNITY_RULES_JA.dont.length);
        expect(COMMUNITY_RULES_EN.after).toHaveLength(COMMUNITY_RULES_JA.after.length);
        const mails = (t: typeof COMMUNITY_RULES_EN) =>
            t.after.map((p) => p.text.includes("{email}"));
        expect(mails(COMMUNITY_RULES_EN)).toEqual(mails(COMMUNITY_RULES_JA));
    });

    it("show both languages, from when they count, and the support address as a link", () => {
        show();
        const main = screen.getByRole("main");
        expect(main).toHaveTextContent(IN_FORCE_ON_JA);
        expect(main).toHaveTextContent(IN_FORCE_ON_EN);
        for (const lang of ["ja", "en"]) {
            const part = within(screen.getByTestId(`community-rules-${lang}`));
            expect(part.getAllByRole("listitem")).toHaveLength(COMMUNITY_RULES_JA.dont.length);
            expect(part.getByRole("link", { name: CONTACT_EMAIL })).toHaveAttribute(
                "href",
                `mailto:${CONTACT_EMAIL}`
            );
        }
        expect(main).not.toHaveTextContent("{email}");
    });

    it("are linked from the footer, routed and in the sitemap", () => {
        show();
        const footer = within(screen.getByRole("contentinfo"));
        expect(
            footer.getByRole("link", { name: /Community Rules|コミュニティルール/ })
        ).toHaveAttribute("href", COMMUNITY_RULES_PATH);
        expect(buildSitemapXml([])).toContain(`https://genosai.dev${COMMUNITY_RULES_PATH}`);
        const main = readFileSync(resolve(__dirname, "../main.tsx"), "utf8");
        expect(main).toContain(`path="${COMMUNITY_RULES_PATH}"`);
    });

    it("name the menu item by the word that is in the menu", () => {
        const { reportMessage, reportComment, reportNote } = ja.safety?.menu ?? {};
        for (const item of [reportMessage, reportComment, reportNote])
            expect(item).toContain("通報する");
        for (const item of [
            en.safety.menu.reportMessage,
            en.safety.menu.reportComment,
            en.safety.menu.reportNote,
        ])
            expect(item).toMatch(/^Report /);
        expect(JSON.stringify(ja.safety)).not.toContain("報告");
    });
});
