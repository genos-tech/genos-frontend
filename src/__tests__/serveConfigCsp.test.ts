// The generated Content-Security-Policy, pinned (MIP-734).
//
// `img-src` used to be `'self' data: blob: https:`, so any note, task body or
// chat message that embedded someone else's image URL beaconed to that host
// the moment it rendered. It is now an allowlist. These tests run the real
// build script into a temp directory and read the header it writes, so they
// fail if the directive drifts, whatever the script's internals look like.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = join(process.cwd(), "scripts", "generate-serve-config.mjs");
const dirs: string[] = [];

type ServeConfig = {
    headers: { source: string; headers: { key: string; value: string }[] }[];
};

const headerOf = (cfg: ServeConfig, key: string): string =>
    cfg.headers.flatMap((rule) => rule.headers).find((h) => h.key === key)!.value;

function generated(env: Record<string, string>): ServeConfig {
    const out = mkdtempSync(join(tmpdir(), "serve-config-"));
    dirs.push(out);
    execFileSync("node", [SCRIPT], {
        env: { PATH: process.env.PATH ?? "", SERVE_CONFIG_OUT_DIR: out, ...env },
        stdio: "pipe",
    });
    return JSON.parse(readFileSync(join(out, "serve.json"), "utf8"));
}

function directives(env: Record<string, string>): Record<string, string[]> {
    const csp = headerOf(generated(env), "Content-Security-Policy");
    return Object.fromEntries(
        csp.split(";").map((d) => {
            const [name, ...sources] = d.trim().split(/\s+/);
            return [name, sources];
        })
    );
}

const PROD = {
    VITE_API_BASE_URL: "https://api.genosai.dev/api/v2",
    VITE_DJANGO_URL: "https://api.genosai.dev",
    VITE_MEDIA_ROOT_DJANGO: "https://api.genosai.dev/media",
    VITE_WS_BASE_URL: "https://app.genosai.dev",
    VITE_COLLAB_URL: "wss://backend-collab-production.up.railway.app",
};

afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

/** The one inline script of index.html (MIP-3879); bootLoadFailureMIP3879 checks the value. */
const BOOT_GUARD_HASH = /^'sha256-[A-Za-z0-9+/]{43}='$/;

describe("img-src", () => {
    const img = () => directives(PROD)["img-src"];

    it("no longer allows any https origin", () => {
        expect(img()).not.toContain("https:");
        expect(img()).not.toContain("*");
        expect(img().some((s) => s === "http:" || s === "https:")).toBe(false);
    });

    it("keeps what the app needs: self, pasted/object-URL images, our own origins", () => {
        expect(img()).toEqual(expect.arrayContaining(["'self'", "data:", "blob:"]));
        expect(img()).toContain("https://api.genosai.dev");
    });

    it("keeps GIPHY and GitHub avatars loading", () => {
        expect(img()).toContain("https://*.giphy.com");
        expect(img()).toContain("https://avatars.githubusercontent.com");
    });

    it("keeps the one external host existing content embeds", () => {
        expect(img()).toContain("https://img.magnific.com");
    });

    it("follows the build environment for our own origins", () => {
        const other = directives({
            ...PROD,
            VITE_DJANGO_URL: "https://api.staging.example.dev",
            VITE_MEDIA_ROOT_DJANGO: "https://media.staging.example.dev/media",
        })["img-src"];
        expect(other).toContain("https://api.staging.example.dev");
        expect(other).toContain("https://media.staging.example.dev");
        expect(other).not.toContain("https://api.genosai.dev");
    });
});

describe("frame-src (MIP-2228)", () => {
    it("allows exactly the API's HTML-note page route and nothing else", () => {
        expect(directives(PROD)["frame-src"]).toEqual(["https://api.genosai.dev/h/"]);
    });

    it("follows the build environment's API origin", () => {
        const other = directives({ ...PROD, VITE_DJANGO_URL: "https://api.staging.example.dev" });
        expect(other["frame-src"]).toEqual(["https://api.staging.example.dev/h/"]);
    });

    it("is never a bare scheme, a wildcard, 'self' or the whole API origin", () => {
        const src = directives(PROD)["frame-src"];
        expect(src).toHaveLength(1);
        expect(src[0]).toMatch(/^https:\/\/[^*/]+\/h\/$/);
        expect(src).not.toContain("'self'");
        expect(src).not.toContain("https://api.genosai.dev");
    });

    it("did not widen the app's own script-src to make scripts in the frame run", () => {
        const scripts = directives(PROD)["script-src"];
        expect(scripts).not.toContain("'unsafe-inline'");
        expect(scripts).not.toContain("'unsafe-eval'");
    });
});

describe("the rest of the policy is untouched", () => {
    it("still locks down objects, base and framing", () => {
        const d = directives(PROD);
        expect(d["object-src"]).toEqual(["'none'"]);
        expect(d["frame-ancestors"]).toEqual(["'none'"]);
        expect(d["base-uri"]).toEqual(["'self'"]);
        expect(d["default-src"]).toEqual(["'self'"]);
    });

    it("never puts a bare scheme source in script-src or connect-src", () => {
        const d = directives(PROD);
        for (const name of ["script-src", "connect-src"]) {
            expect(d[name]).not.toContain("https:");
            expect(d[name]).not.toContain("http:");
        }
    });
});

describe("Cloudflare Turnstile (MIP-2294)", () => {
    const CF = "https://challenges.cloudflare.com";

    it("adds nothing to a build with no site key", () => {
        const d = directives(PROD);
        expect(d["script-src"]).not.toContain(CF);
        expect(d["frame-src"]).not.toContain(CF);
    });

    it("allows its script and frame, and nothing else, with a site key", () => {
        const d = directives({ ...PROD, VITE_TURNSTILE_SITE_KEY: "0x4AAA" });
        expect(d["script-src"]).toContain(CF);
        expect(d["frame-src"]).toEqual(["https://api.genosai.dev/h/", CF]);
        expect(d["connect-src"]).not.toContain(CF);
    });
});

describe("Permissions-Policy (MIP-3532)", () => {
    // The header a build serves, and the baseline for a build that skips the script.
    const policies = {
        generated: () => generated(PROD),
        "public/serve.json": (): ServeConfig =>
            JSON.parse(readFileSync(join(process.cwd(), "public", "serve.json"), "utf8")),
    };

    it.each(Object.entries(policies))(
        "%s: microphone, camera and screen share for our own site only",
        (_name, read) => {
            expect(headerOf(read(), "Permissions-Policy")).toBe(
                "camera=(self), microphone=(self), display-capture=(self), geolocation=()"
            );
        }
    );
});

describe("LiveKit, the media server of huddles (MIP-3532)", () => {
    const added = (address: string) => {
        const before = directives(PROD);
        const after = directives({ ...PROD, VITE_LIVEKIT_URL: address });
        // Only connect-src may differ, and that WebAssembly of our own may be compiled
        // (MIP-3897): no script, frame, image or media from there.
        const scripts = after["script-src"].filter((s) => s !== "'wasm-unsafe-eval'");
        expect({ ...after, "script-src": scripts, "connect-src": [] }).toEqual({
            ...before,
            "connect-src": [],
        });
        return after["connect-src"].filter((s) => !before["connect-src"].includes(s));
    };

    it("adds nothing to a build with no address", () => {
        expect(directives(PROD)["connect-src"].join(" ")).not.toContain("livekit");
        expect(added("")).toEqual([]);
        expect(added("   ")).toEqual([]);
    });

    it("allows LiveKit Cloud's hosts for a LiveKit Cloud address", () => {
        expect(added("wss://genos-abc123.livekit.cloud")).toEqual([
            "https://*.livekit.cloud",
            "wss://*.livekit.cloud",
        ]);
    });

    it("allows exactly our own server's address, and nothing of LiveKit Cloud", () => {
        const own = ["wss://calls.example.dev", "https://calls.example.dev"];
        expect(added("wss://calls.example.dev")).toEqual(own);
        expect(added("wss://calls.example.dev/some/path")).toEqual(own);
        expect(added("ws://localhost:7880")).toEqual([
            "ws://localhost:7880",
            "http://localhost:7880",
        ]);
    });

    it("does not take a look-alike host for LiveKit Cloud", () => {
        for (const host of ["livekit.cloud.example.dev", "notlivekit.cloud"]) {
            expect(added(`wss://${host}`)).toEqual([`wss://${host}`, `https://${host}`]);
        }
    });

    it("ignores an address that is not a web or socket address", () => {
        expect(added("genos-abc123.livekit.cloud")).toEqual([]);
        expect(added("localhost:7880")).toEqual([]);
        expect(added("javascript:alert(1)")).toEqual([]);
    });
});

describe("script-src and analytics", () => {
    const POSTHOG = {
        VITE_POSTHOG_HOST: "https://us.i.posthog.com",
        VITE_POSTHOG_KEY: "phc_ours",
    };

    it("names the library's files and our own project, not the host every customer shares", () => {
        const csp = directives({ ...PROD, ...POSTHOG });
        expect(csp["script-src"]).toEqual([
            "'self'",
            expect.stringMatching(BOOT_GUARD_HASH),
            "https://us-assets.i.posthog.com/static/",
            "https://us-assets.i.posthog.com/array/phc_ours/",
        ]);
        expect(csp["connect-src"]).toEqual(
            expect.arrayContaining(["https://us.i.posthog.com", "https://us-assets.i.posthog.com"])
        );
    });

    it("allows nothing in a build without analytics", () => {
        expect(directives(PROD)["script-src"]).toEqual([
            "'self'",
            expect.stringMatching(BOOT_GUARD_HASH),
        ]);
    });
});

/** MIP-3897: the background blur of huddles is WebAssembly, served by Genos. */
describe("WebAssembly", () => {
    const scripts = (env: Record<string, string>) => directives(env)["script-src"];

    it("may be compiled in a build that has huddles, and nothing else is widened", () => {
        const csp = scripts({ ...PROD, VITE_LIVEKIT_URL: "wss://x.livekit.cloud" });
        expect(csp).toContain("'wasm-unsafe-eval'");
        expect(csp).not.toContain("'unsafe-eval'");
        expect(csp).not.toContain("'unsafe-inline'");
        expect(csp.some((source) => source.startsWith("https://"))).toBe(false);
    });

    it("may not in a build without huddles", () => {
        expect(scripts(PROD)).not.toContain("'wasm-unsafe-eval'");
    });
});
