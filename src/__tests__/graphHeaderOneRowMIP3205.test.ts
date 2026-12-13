// @vitest-environment node
/**
 * MIP-3205: the task graph header's two view controls sit at the same spot in every view. The Graph
 * view shows more facts (the verdict, the counts), and they pushed the controls to a second row.
 * Laid out in a REAL browser (jsdom lays nothing out). Needs a Chrome (`CHROME_BIN` or the usual
 * paths): skips locally without one and fails in CI, like `ForceDeleteDialogMIP1584`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findChrome, launchChrome, startHarnessServer, type Browser } from "./browser/realBrowser";

const chrome = findChrome();
if (!chrome && process.env.CI) {
    throw new Error("graphHeaderOneRowMIP3205 needs a Chrome in CI (set CHROME_BIN).");
}

type Box = { top: number; left: number; right: number };
type Measured = { toggle: Box; days: Box; card: Box; width: number };

// The header and the phone row are both in the page; only the one for this width is laid out.
const MEASURE = `(() => {
    const box = (selector) => {
        const found = [...document.querySelectorAll(selector)]
            .map((e) => e.getBoundingClientRect()).find((r) => r.width > 0);
        return found && { top: found.top, left: found.left, right: found.right };
    };
    return {
        toggle: box('[aria-label="toggle closed"]'),
        days: box('[aria-label*="orking days"]'),
        card: box('[role="dialog"] [role="progressbar"]'),
        width: document.querySelector('[role="dialog"]').getBoundingClientRect().right,
    };
})()`;

describe.skipIf(!chrome)("task graph header, laid out in a real browser", () => {
    let browser: Browser;
    let origin: string;
    let closeServer: () => Promise<void>;

    beforeAll(async () => {
        const started = await startHarnessServer();
        origin = started.origin;
        closeServer = () => started.server.close();
        browser = await launchChrome(chrome!);
    }, 180_000);

    afterAll(async () => {
        const bounded = (p: Promise<unknown> | undefined) =>
            Promise.race([p, new Promise((r) => setTimeout(r, 20_000))]).catch(() => undefined);
        await bounded(browser?.close());
        await bounded(closeServer?.());
    }, 60_000);

    const measure = async (view: string, width: number) => {
        const page = await browser.open(
            `${origin}/src/__tests__/browser/graphHeader.html?view=${view}`,
            { width, height: 800, touch: width < 600 }
        );
        await page.waitFor(
            `document.querySelector('[aria-label*="orking days"]')`,
            "harness did not render",
            120_000
        );
        // Past the dialog's entry animation, which scales it.
        await page.eval("new Promise((r) => setTimeout(r, 600))");
        return page.eval<Measured>(MEASURE);
    };

    for (const width of [1440, 1280, 800, 390]) {
        it(`at ${width}px: the controls do not move between Graph and the other views`, async () => {
            const graph = await measure("graph", width);
            const other = await measure("other", width);

            expect(graph.toggle).toEqual(other.toggle);
            expect(graph.days).toEqual(other.days);
            // Beside the facts card, inside the dialog.
            expect(graph.days.right).toBeLessThanOrEqual(graph.width);
            expect(graph.toggle.left).toBeGreaterThanOrEqual(graph.card.right);
        }, 180_000);
    }
});
