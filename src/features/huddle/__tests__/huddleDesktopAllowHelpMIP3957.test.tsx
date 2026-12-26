import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ar } from "../../../i18n/locales/ar";
import { en } from "../../../i18n/locales/en";
import { es } from "../../../i18n/locales/es";
import { fr } from "../../../i18n/locales/fr";
import { hi } from "../../../i18n/locales/hi";
import { ja } from "../../../i18n/locales/ja";
import { zh } from "../../../i18n/locales/zh";
import { withHuddle } from "../../../i18n/sections/huddle";
import { HuddleAllowDialog } from "../HuddleAllowDialog";

const agents = {
    mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143.0 Safari/537.36",
    windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0 Safari/537.36",
    linux: "Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0 Safari/537.36",
};

const openIn = (agent: string) => {
    vi.stubGlobal("genosDesktop", {});
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
    render(<HuddleAllowDialog open onClose={() => {}} onDone={() => {}} />);
    return screen.getAllByRole("listitem").map((item) => item.textContent);
};

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("Huddle help in the desktop app (MIP-3957)", () => {
    it.each(["windows", "linux"] as const)("%s: names the app's own Settings", (system) => {
        expect(openIn(agents[system])).toEqual([
            'In the Genos app, open Settings. Set "Microphone and camera" to "Allow".',
            "Then try again. Still blocked? Check your computer's privacy settings for the microphone and camera.",
        ]);
    });

    it("Mac: names the computer's privacy settings", () => {
        expect(openIn(agents.mac)).toEqual([
            "Open your computer's privacy settings for the microphone and camera.",
            "Turn on Genos, then try again. Not listed there? Update the Genos app.",
        ]);
    });

    it.each(Object.entries({ en, ar, es, fr, hi, ja, zh }))(
        "%s: has its own words, with the names the app's Settings shows",
        (locale, catalog) => {
            const words = withHuddle(catalog).huddle.allow.desktopAsks;
            for (const name of ["Settings", "Microphone and camera", "Allow"])
                expect(words.open).toContain(name);
            if (locale !== "en") {
                const english = withHuddle(en).huddle.allow.desktopAsks;
                expect(words.open).not.toBe(english.open);
                expect(words.allow).not.toBe(english.allow);
            }
        }
    );
});
