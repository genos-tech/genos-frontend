import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { I18nProvider, loadLocale, useTranslation } from "../i18n";
import { en } from "../i18n/locales/en";
import { enFull } from "../i18n/locales/en/full";
import { LOCALE_STORAGE_KEY } from "../i18n/localeSource";
import { withSettings } from "../i18n/sections/settings";
import { withTasks } from "../i18n/sections/tasks";

// English sections load with the screens that read them, not in the entry (MIP-2716).

const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const sources = (dir: string, out: string[] = []): string[] => {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
            if (name !== "__tests__") sources(path, out);
        } else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(path);
    }
    return out;
};

const Probe = () => {
    const { t } = useTranslation(withTasks, withSettings);
    return (
        <>
            <p>{t.tasks.dueLabel.dueToday}</p>
            <p>{t.tasks.filters.open}</p>
            <p>{t.settings.title}</p>
            <p>{t.settings.language.heading}</p>
        </>
    );
};

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe("English catalog sections", () => {
    it("are complete on the first render, core and section keys alike", () => {
        render(
            <I18nProvider>
                <Probe />
            </I18nProvider>
        );
        for (const text of [
            enFull.tasks.dueLabel.dueToday,
            enFull.tasks.filters.open,
            enFull.settings.title,
            enFull.settings.language.heading,
        ]) {
            expect(screen.getByText(text)).toBeTruthy();
        }
    });

    it("show the locale's words on the first render once it is booted", async () => {
        const ja = await loadLocale("ja");
        window.localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
        render(
            <I18nProvider>
                <Probe />
            </I18nProvider>
        );
        expect(screen.getByText(withSettings(ja).settings.title)).toBeTruthy();
        expect(screen.getByText(withTasks(ja).tasks.dueLabel.dueToday)).toBeTruthy();
        expect(screen.queryByText(enFull.settings.title)).toBeNull();
    });

    it("keep one identity per catalog, so memos on `t` hold", () => {
        expect(withTasks(en)).toBe(withTasks(en));
        expect(withTasks(withSettings(en))).toBe(withTasks(withSettings(en)));
    });

    it("are not part of the core catalog", () => {
        for (const key of ["inbox", "genos", "featuresPage", "demoPage"]) {
            expect(en).not.toHaveProperty(key);
        }
        expect(en.settings).not.toHaveProperty("title");
        expect(en.tasks).not.toHaveProperty("dueLabel");
    });

    it("are never put back by an app module importing the whole catalog", () => {
        const offenders = sources(srcDir)
            .filter((file) =>
                /^import (?!type)[^;]*locales\/en\/full["']/m.test(readFileSync(file, "utf8"))
            )
            .map((file) => relative(srcDir, file));
        expect(offenders).toEqual([]);
    });
});
