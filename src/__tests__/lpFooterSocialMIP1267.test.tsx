/**
 * MIP-1267: the public footer links Genos's own X and LinkedIn accounts, opening them in a new
 * tab, with a name that says whose account it is in both languages.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { persistLocale } from "../i18n/localeSource";
import { LpShell } from "../lp/kit/LpShell";
import * as funnel from "../services/marketingFunnel";

const renderFooter = (lang: "en" | "ja") => {
    persistLocale(lang);
    render(
        <MemoryRouter initialEntries={["/home"]}>
            <LpShell active="home">{() => null}</LpShell>
        </MemoryRouter>
    );
    return within(screen.getByRole("contentinfo"));
};

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("footer social links", () => {
    it.each([
        ["en", "Genos on X", "Genos on LinkedIn"],
        ["ja", "XのGenos", "LinkedInのGenos"],
    ] as const)("%s: two named external links", (lang, xName, linkedinName) => {
        const footer = renderFooter(lang);
        for (const [name, href, cta] of [
            [xName, "https://x.com/genosaidev", "footer_x"],
            [linkedinName, "https://www.linkedin.com/company/genosaidev/", "footer_linkedin"],
        ]) {
            const link = footer.getByRole("link", { name });
            expect(link.getAttribute("href")).toBe(href);
            expect(link.getAttribute("target")).toBe("_blank");
            expect(link.getAttribute("rel")).toBe("noopener noreferrer");
            expect(link.getAttribute("data-cta")).toBe(cta);
        }
    });

    it("reports a press like the other footer buttons", () => {
        const track = vi.spyOn(funnel, "trackCtaClicked").mockImplementation(() => {});
        const footer = renderFooter("en");
        fireEvent.click(footer.getByRole("link", { name: "Genos on X" }));
        expect(track).toHaveBeenCalledWith("footer_x", "/home", "en");
    });
});
