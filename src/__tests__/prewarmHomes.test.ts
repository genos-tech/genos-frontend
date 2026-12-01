import { afterEach, describe, expect, it } from "vitest";

import { currentConnection, shouldPrewarm } from "../services/prewarmHomes";

describe("shouldPrewarm (MIP-2721)", () => {
    it.each([
        ["no Network Information API", undefined, true],
        ["null", null, true],
        ["a fast connection", { effectiveType: "4g" }, true],
        ["Save-Data on", { saveData: true, effectiveType: "4g" }, false],
        ["Save-Data on, type unknown", { saveData: true }, false],
        ["3g", { effectiveType: "3g" }, false],
        ["2g", { effectiveType: "2g" }, false],
        ["slow-2g", { effectiveType: "slow-2g" }, false],
        ["an unknown type", { effectiveType: "" }, true],
        ["an empty object", {}, true],
    ])("%s", (_name, connection, expected) => {
        expect(shouldPrewarm(connection as never)).toBe(expected);
    });
});

describe("currentConnection", () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "connection");
    afterEach(() => {
        if (original) Object.defineProperty(navigator, "connection", original);
        else delete (navigator as unknown as Record<string, unknown>).connection;
    });

    it("is null where the browser has no Network Information API", () => {
        delete (navigator as unknown as Record<string, unknown>).connection;
        expect(currentConnection()).toBeNull();
    });

    it("hands back what the browser reports", () => {
        Object.defineProperty(navigator, "connection", {
            value: { saveData: true },
            configurable: true,
        });
        expect(currentConnection()).toEqual({ saveData: true });
    });
});
