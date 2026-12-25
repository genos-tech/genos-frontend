/**
 * The floating comment card: as tall as min(480px, 70dvh), never more than the room the window has
 * on the side it opens, and 8px clear of the window's edges. Other floating menus stay at 300px.
 *
 * jsdom lays nothing out, so the heights are read from App.css by selector matching, and the
 * placement runs floating-ui's real middleware over made-up rectangles.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { computePosition, type Platform, type Rect } from "@floating-ui/react";
import { describe, expect, it } from "vitest";

import { COMMENT_CARD_UI_OPTIONS } from "../components/editors/sub/commentCardPlacement";

const appCss = readFileSync(join(__dirname, "..", "App.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    ""
);

/** The max-height App.css gives a floating wrapper: the most specific matching rule wins. */
const maxHeightOf = (html: string): string | undefined => {
    const host = document.createElement("div");
    host.innerHTML = html;
    const wrapper = host.firstElementChild!;
    const matching = [...appCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .map(([, selector, body]) => ({
            selector: selector.trim(),
            value: /(?:^|;)\s*max-height:\s*([^;]+?)\s*!important/.exec(body)?.[1],
        }))
        .filter((rule) => rule.value && rule.selector.includes("data-floating-ui-focusable"))
        .filter((rule) => wrapper.matches(rule.selector))
        // Later and longer is more specific among these: the plain rule, then its refinement.
        .sort((a, b) => a.selector.length - b.selector.length);
    return matching.at(-1)?.value?.replace(/\s+/g, " ");
};

describe("the height of a floating element", () => {
    it("lets the comment card reach min(480px, 70dvh), within the room it has", () => {
        const card = `<div data-floating-ui-focusable=""><span></span><div class="bn-thread"></div></div>`;
        expect(maxHeightOf(card)).toBe("min(480px, 70dvh, var(--comment-card-room, 480px))");
    });

    it("keeps every other floating menu at 300px", () => {
        const menu = `<div data-floating-ui-focusable=""><div class="bn-suggestion-menu"></div></div>`;
        expect(maxHeightOf(menu)).toBe("300px");
    });
});

/** Place a 420x480 card (or narrower, on a phone) under a line of text in a window of this size. */
const place = async (window: { width: number; height: number }, anchor: Rect) => {
    const floating = document.createElement("div");
    const card = { width: Math.min(420, window.width - 16), height: 480 };
    const height = () => {
        const room = parseFloat(floating.style.getPropertyValue("--comment-card-room"));
        return Number.isNaN(room) ? card.height : Math.min(card.height, room);
    };
    const platform = {
        getElementRects: async () => ({
            reference: anchor,
            floating: { x: 0, y: 0, width: card.width, height: height() },
        }),
        getDimensions: async () => ({ width: card.width, height: height() }),
        getClippingRect: async () => ({ x: 0, y: 0, ...window }),
    } as unknown as Platform;
    const result = await computePosition(document.createElement("div"), floating, {
        platform,
        placement: "bottom",
        middleware: COMMENT_CARD_UI_OPTIONS.useFloatingOptions!.middleware,
    });
    return { ...result, width: card.width, height: height() };
};

describe("where the comment card opens", () => {
    const phone = { width: 390, height: 780 };
    const desktop = { width: 1440, height: 900 };

    it("keeps 8px from the left edge of a phone screen", async () => {
        const card = await place(phone, { x: 20, y: 100, width: 60, height: 20 });
        expect(card.x).toBe(8);
        expect(phone.width - (card.x + card.width)).toBeGreaterThanOrEqual(8);
    });

    it("keeps 8px from the right edge", async () => {
        const card = await place(phone, { x: 330, y: 100, width: 50, height: 20 });
        expect(phone.width - (card.x + card.width)).toBe(8);
    });

    it("opens upwards near the bottom of the window, at its full height", async () => {
        const card = await place(desktop, { x: 600, y: 840, width: 80, height: 20 });
        expect(card.placement).toBe("top");
        expect(card.height).toBe(480);
        expect(card.y).toBeGreaterThanOrEqual(8);
    });

    it.each([
        ["desktop", desktop],
        ["phone", phone],
    ])("shrinks to stay inside a %s window from the middle of it", async (_, window) => {
        const card = await place(window, { x: 100, y: window.height / 2, width: 80, height: 20 });
        expect(card.height).toBeLessThan(480);
        expect(card.y).toBeGreaterThanOrEqual(8);
        expect(card.y + card.height).toBeLessThanOrEqual(window.height - 8);
    });

    it("stays usable in a window with hardly any room", async () => {
        const card = await place(
            { width: 390, height: 300 },
            { x: 100, y: 140, width: 80, height: 20 }
        );
        expect(card.height).toBe(200);
    });
});
