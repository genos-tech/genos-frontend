import { describe, expect, it } from "vitest";

import { toneCss } from "../features/tasks/meta/taskTone";
import { MAX_TASK_WEIGHT, weightBand } from "../features/tasks/utils/taskWeight";
import { THEME_IDS } from "../theme/themePalettes";
import { composite, contrast } from "../theme/tokens/color";
import { buildRoles, Mode, RoleColors } from "../theme/tokens/roles";

const WEIGHTS = Array.from({ length: MAX_TASK_WEIGHT }, (_, i) => i + 1);

/** The number's colour and the tint behind it, as `toneCss` names them for each tone. */
const paint = (r: RoleColors, weight: number): { text: string; fill: string } => {
    const { tone } = weightBand(weight);
    // The chip lays the tint on its own surface, whatever the row under it does.
    const on = (tint: { hex: string; a: number }) => composite(tint.hex, tint.a, r.surface);
    if (tone === "neutral") return { text: r.textSecondary, fill: on(r.hover) };
    const role = r[tone as "danger" | "warning" | "info"];
    return { text: role.text, fill: on(role.subtle) };
};

describe("the Task Weight chip's number (MIP-3185)", () => {
    it("is painted from the tone this test measures", () => {
        expect(toneCss("neutral")).toMatchObject({
            text: "var(--g-text-secondary)",
            subtle: "var(--g-hover)",
        });
        expect(toneCss("danger").text).toBe("var(--g-danger-text)");
    });

    it.each(THEME_IDS.flatMap((id) => (["light", "dark"] as Mode[]).map((m) => [id, m] as const)))(
        "is at least 4.5:1 on every weight, %s %s",
        (id, mode) => {
            const r = buildRoles(id, mode);
            const low = WEIGHTS.filter((w) => {
                const { text, fill } = paint(r, w);
                return contrast(text, fill) < 4.5;
            });
            expect(low).toEqual([]);
        }
    );
});
