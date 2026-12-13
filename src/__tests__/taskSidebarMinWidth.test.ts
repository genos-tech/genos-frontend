import { describe, expect, it } from "vitest";

import { SIDEBAR_MIN_PX, sidebarMinPercent } from "../features/tasks/hooks/useSidebarMinPercent";

describe("Tasks sidebar floor (MIP-3246)", () => {
    it("is at least the pixel floor on a laptop-width window", () => {
        for (const width of [1032, 1372, 1852]) {
            expect((sidebarMinPercent(width) / 100) * width).toBeGreaterThanOrEqual(
                SIDEBAR_MIN_PX
            );
        }
    });

    it("keeps the old 10% share on a wide window", () => {
        expect(sidebarMinPercent(2500)).toBe(10);
    });

    it("never takes more than a quarter, and ignores a hidden page", () => {
        expect(sidebarMinPercent(600)).toBe(25);
        expect(sidebarMinPercent(0)).toBe(10);
    });
});
