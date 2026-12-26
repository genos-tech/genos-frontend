import { afterEach, describe, expect, it, vi } from "vitest";

import { browserKind } from "../browserKind";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const KIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)";

afterEach(() => vi.unstubAllGlobals());

describe("browserKind: which steps allow the microphone", () => {
    it.each([
        ["chrome", `${MAC} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36`, 0],
        ["chrome", "Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile Safari/537.36", 5],
        ["chrome", "Mozilla/5.0 (Windows NT 10.0) Chrome/143.0 Safari/537.36 Edg/143.0", 0],
        ["firefox", "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0", 0],
        ["safari", `${MAC} ${KIT} Version/26.0 Safari/605.1.15`, 0],
        ["ios", `Mozilla/5.0 (iPhone; CPU iPhone OS 26_0) ${KIT} CriOS/143.0 Safari/604.1`, 5],
        // An iPad calls itself a Mac.
        ["ios", `${MAC} ${KIT} Version/26.0 Safari/605.1.15`, 5],
    ])("%s (%#)", (kind, agent, touchPoints) => {
        expect(browserKind(agent, touchPoints)).toBe(kind);
    });

    it("the desktop app has steps of its own", () => {
        vi.stubGlobal("genosDesktop", {});
        expect(browserKind(`${MAC} Chrome/143.0 Safari/537.36`, 0)).toBe("desktop");
    });

    it.each(["Windows NT 10.0; Win64; x64", "X11; Linux x86_64"])(
        "the desktop app asks by itself on %s",
        (system) => {
            vi.stubGlobal("genosDesktop", {});
            const agent = `Mozilla/5.0 (${system}) Chrome/143.0 Safari/537.36`;
            expect(browserKind(agent, 0)).toBe("desktopAsks");
        }
    );
});
