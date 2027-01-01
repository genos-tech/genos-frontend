/** MIP-4209: the way from the Genos settings tab to the connected AI apps. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OPEN_SETTINGS_EVENT } from "../components/layout/settingsEvents";
import { GenosSettingsPanel } from "../features/genos/memory/GenosSettingsPanel";
import type { SkillsHost } from "../features/genos/skills/skillsHost";
import { settings } from "../i18n/locales/en/settings";

vi.mock("../features/genos/skills/SkillsEntryCard", () => ({ SkillsEntryCard: () => null }));

describe("Genos settings: the way to connected AI apps", () => {
    it("asks for the Developer tab, where the apps are changed and disconnected", () => {
        const asked = vi.fn();
        window.addEventListener(OPEN_SETTINGS_EVENT, (e) => asked((e as CustomEvent).detail));
        render(
            <GenosSettingsPanel skillsHost={{} as SkillsHost} teamId="team">
                {null}
            </GenosSettingsPanel>
        );
        const m = settings.genosMemory;
        fireEvent.click(screen.getByRole("button", { name: `${m.appsOpen}: ${m.appsHeading}` }));
        expect(asked).toHaveBeenCalledWith({ tab: "developer" });
    });
});
