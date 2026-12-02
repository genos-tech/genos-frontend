import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// MIP-2734: after a sockets or API deploy every open tab reconnects, and each connect costs the API
// several calls. socket.io's default jitter (0.5) put every tab's first retry in the same 2.5-7.5 s window
// (5 s base); `randomizationFactor: 1` spreads it over 0-10 s. The options live inside `io(...)` calls
// that are not exported, so the rule is checked at the source: each of the two web sockets sets it.

const SRC = join(__dirname, "..");

const SOCKETS = [
    ["the legacy `/` namespace socket", "hooks/common/useWebSocket.ts"],
    ["the `/v3` namespace socket", "services/channel/useChannelServiceBootstrap.ts"],
] as const;

describe("the web sockets retry with full jitter", () => {
    for (const [what, file] of SOCKETS) {
        it(`${what} sets randomizationFactor: 1 next to its reconnection delay`, () => {
            const source = readFileSync(join(SRC, file), "utf8");
            const options = source.match(/reconnectionDelay:\s*5000,[\s\S]{0,600}?timeout:/);
            expect(options, `${file} has no reconnectionDelay block`).not.toBeNull();
            expect(options![0]).toMatch(/randomizationFactor:\s*1\b/);
        });
    }
});
