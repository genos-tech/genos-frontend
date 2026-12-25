/**
 * The publish checklist follows the chosen language (MIP-3734): the server's sentences are shown
 * from the catalog, in the dialog's rows and in the list shown when publishing is refused.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { publishServerText, SERVER_SENTENCES } from "../features/genos/skills/publishServerText";
import { SkillPublishDialog } from "../features/genos/skills/SkillPublishDialog";
import * as api from "../features/genos/skills/skillsApi";
import { I18nProvider, loadLocale } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok", currentTeamId: "team-1" }),
}));

vi.mock("../features/genos/skills/skillsApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/genos/skills/skillsApi")>()),
    fetchPublishCheck: vi.fn(),
    publishToHub: vi.fn(),
}));

const CHECKS = [
    { key: "plan", ok: false, text: "Publishing needs the Core plan" },
    { key: "age", ok: true, text: "Account at least 7 days old" },
    {
        key: "details",
        ok: false,
        text: "Add a description. A public skill cannot contain @ and # chips. Remove them.",
    },
    {
        key: "automatic-check",
        ok: true,
        text: "The automatic safety check found nothing to look at",
    },
];

const open = () =>
    render(
        <CssVarsProvider>
            <I18nProvider>
                <SkillPublishDialog
                    skill={{ id: "s1", title: "Weekly update" } as api.SkillRow}
                    onClose={vi.fn()}
                    onPublished={vi.fn()}
                />
            </I18nProvider>
        </CssVarsProvider>
    );

const CATALOGS = { ja, es, fr, zh, ar, hi } as const;

beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.fetchPublishCheck).mockResolvedValue({
        ok: true,
        data: {
            ready: false,
            checks: CHECKS,
            profile: {
                handle: "ana",
                displayName: "Ana",
                publicSkills: 0,
                limits: { publishesPerDay: 5, publicSkillsMax: 50, starsPerDay: 100 },
            },
        },
    });
});

describe.each(["ja", "ar"] as const)("the publish checklist in %s", (locale) => {
    it("shows every row in that language", async () => {
        localStorage.setItem("genos-locale", locale);
        await loadLocale(locale);
        const words = CATALOGS[locale].settings!.genosSkills!.hub!.publish!.server!;
        open();
        const list = await screen.findByRole("list", {
            name: CATALOGS[locale].settings!.genosSkills!.hub!.publish!.checklist!,
        });
        const rows = within(list)
            .getAllByRole("listitem")
            .map((row) => row.querySelector("p")?.textContent);
        expect(rows).toEqual([
            words.planNeeded,
            words.ageOk!.replace("{days}", "7"),
            `${words.addDescription}${locale === "ja" ? "" : " "}${words.noChips}`,
            words.scanOk,
        ]);
    });
});

describe("a refused publish", () => {
    it("lists what is missing in the reader's language", async () => {
        localStorage.setItem("genos-locale", "ja");
        await loadLocale("ja");
        vi.mocked(api.fetchPublishCheck).mockResolvedValue({
            ok: true,
            data: {
                ready: true,
                checks: [{ key: "plan", ok: true, text: "Core plan or above" }],
                profile: {
                    handle: "ana",
                    displayName: "Ana",
                    publicSkills: 0,
                    limits: { publishesPerDay: 5, publicSkillsMax: 50, starsPerDay: 100 },
                },
            },
        });
        vi.mocked(api.publishToHub).mockResolvedValue({
            ok: false,
            reason: "error",
            message: "This skill cannot be public yet: Add a title.",
            problems: ["Add a title."],
        });
        const user = userEvent.setup();
        open();
        const publish = ja.settings!.genosSkills!.hub!.publish!;
        await user.click(await screen.findByRole("checkbox"));
        await user.click(screen.getByRole("button", { name: publish.confirm! }));
        expect(await screen.findByText(publish.server!.addTitle!)).toBeInTheDocument();
        expect(screen.getByRole("alert")).toHaveTextContent(publish.failed!);
        expect(screen.queryByText(/This skill cannot be public yet/)).toBeNull();
    });
});

describe("the server's sentences", () => {
    const enWords = en.settings.genosSkills.hub.publish.server;

    it("are the English catalog's", () => {
        expect(enWords).toEqual(SERVER_SENTENCES);
    });

    it.each(Object.keys(CATALOGS) as Array<keyof typeof CATALOGS>)("each read in %s", (locale) => {
        const words = CATALOGS[locale].settings!.genosSkills!.hub!.publish!.server!;
        for (const [key, sentence] of Object.entries(SERVER_SENTENCES)) {
            const shown = publishServerText(
                sentence.replace(/\{(days|count)\}/, "7"),
                words as never
            );
            expect(shown).toBe(words[key as keyof typeof words]!.replace(/\{(days|count)\}/, "7"));
            expect(shown).not.toBe(sentence.replace(/\{(days|count)\}/, "7"));
        }
    });

    it("keeps a sentence it does not know as the server wrote it", () => {
        const text = "Add a title. Something new the server says.";
        expect(
            publishServerText(text, ja.settings!.genosSkills!.hub!.publish!.server as never)
        ).toBe(text);
    });
});
