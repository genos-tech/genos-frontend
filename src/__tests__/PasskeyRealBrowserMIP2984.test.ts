// @vitest-environment node
/**
 * MIP-2984: passkeys walked end to end in a REAL browser, with Chrome's DevTools virtual
 * authenticator (ctap2, built into the device, discoverable credentials, user verification). The
 * browser's own WebAuthn runs; the screens are the app's; the server is `browser/fakePasskeyApi`,
 * which verifies nothing. Not covered here: real devices, their sheets and the phone QR.
 *
 * One page and one authenticator for the whole walk, so the steps run in order and each depends
 * on the one before. Needs a Chrome (`CHROME_BIN` or the usual paths): skips locally without one
 * and fails in CI, like the other real-browser tests.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { EMAIL, FakePasskeyApi, PASSWORD } from "./browser/fakePasskeyApi";
import {
    findChrome,
    launchChrome,
    startHarnessServer,
    type Browser,
    type Page,
} from "./browser/realBrowser";

const chrome = findChrome();
if (!chrome && process.env.CI) {
    throw new Error("PasskeyRealBrowserMIP2984 needs a Chrome in CI (set CHROME_BIN).");
}

/**
 * Never called. The page loads the harness by URL, so without this import `vitest related` (what a
 * pull request runs) could not tell that a change to the passkey screens affects this test.
 */
export const harnessSources = () => import("./browser/passkeysHarness");

type Credential = { credentialId: string; isResidentCredential: boolean; rpId?: string };

const FAILED = "That passkey didn't work. Try again, or sign in with your password.";

describe.skipIf(!chrome)("passkeys with a virtual authenticator, in a real browser", () => {
    const api = new FakePasskeyApi();
    let browser: Browser;
    let page: Page;
    let authenticatorId: string;
    let url: string;
    let closeServer: () => Promise<void>;

    /** Waits until a page expression is truthy and returns it. Survives a navigation. */
    const until = async <T>(
        expression: string,
        what = expression,
        timeout = 60_000
    ): Promise<T> => {
        const t0 = Date.now();
        for (;;) {
            try {
                // An element cannot be handed back by value: `true` stands for it.
                const value = await page.eval<T>(
                    `((v) => (v instanceof Node ? true : v))(${expression})`
                );
                await page.polled(Boolean(value));
                if (value) return value;
            } catch (e) {
                if (!/context|destroyed|navigat/i.test(String(e))) throw e;
            }
            if (Date.now() - t0 > timeout) {
                const text = await page.eval<string>("document.body.innerText").catch(() => "");
                const calls = api.calls.map((c) => `${c.method} ${c.path} ${c.status}`);
                throw new Error(
                    `waited for ${what}\npage:\n${text}\ncalls:\n${calls.slice(-12).join("\n")}`
                );
            }
            await new Promise((r) => setTimeout(r, 100));
        }
    };

    const button = (text: string, within = "document") =>
        `[...(${within}?.querySelectorAll('button,[role="menuitem"]') ?? [])]
            .find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled)`;

    /** A real mouse click, once the element is there, on screen and not covered. */
    const click = async (element: string) => {
        const at = await until<{ x: number; y: number }>(
            `(() => {
                const el = ${element};
                if (!el) return null;
                el.scrollIntoView({ block: "center" });
                const r = el.getBoundingClientRect();
                const x = r.x + r.width / 2, y = r.y + r.height / 2;
                const hit = document.elementFromPoint(x, y);
                return hit && el.contains(hit) ? { x, y } : null;
            })()`,
            `something to click: ${element}`
        );
        for (const type of ["mousePressed", "mouseReleased"]) {
            await page.send("Input.dispatchMouseEvent", {
                type,
                ...at,
                button: "left",
                clickCount: 1,
            });
        }
    };

    const type = async (selector: string, text: string) => {
        await until(`document.querySelector(${JSON.stringify(selector)})`);
        await page.eval(`document.querySelector(${JSON.stringify(selector)}).focus()`);
        await page.send("Input.insertText", { text });
    };

    const go = async (path: string, { autofill = false } = {}) => {
        // Through a blank route first, so the screen asked for is mounted anew.
        await until("window.__go && true");
        await page.eval("window.__go('/')");
        await page.eval(`window.__autofill = ${autofill}; window.__gets = [];`);
        await page.eval(`window.__go(${JSON.stringify(path)})`);
    };

    /** Loads the harness again; the authenticator and the fake server keep what they hold. */
    const reload = async () => {
        const loaded = new Promise<void>((resolve) =>
            page.on((method) => method === "Page.loadEventFired" && resolve())
        );
        await page.send("Page.navigate", { url });
        await loaded;
        await until("window.__go && true");
    };

    const credentials = async () =>
        (
            await page.send<{ credentials: Credential[] }>("WebAuthn.getCredentials", {
                authenticatorId,
            })
        ).credentials;

    const gets = () => page.eval<string[]>("window.__gets");
    const signedIn = () => until(`document.querySelector('[data-testid="signed-in"]')`);
    // "Confirm it's you" and the name are dialogs; "Remove this passkey?" is an alert dialog.
    const dialog = `document.querySelector('[role="dialog"]')`;
    const removeDialog = `document.querySelector('[role="alertdialog"]')`;
    const confirmPassword = async () => {
        await type('[role="dialog"] input[type="password"]', PASSWORD);
        await click(button("Continue", dialog));
    };

    beforeAll(async () => {
        // The fake answers on the page's own origin, with no human check, whatever a local
        // `.env` says. Vite reads these over its env files.
        vi.stubEnv("VITE_API_BASE_URL", "");
        vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "");
        const started = await startHarnessServer();
        closeServer = () => started.server.close();
        // WebAuthn has no relying party for an IP address: the page must be on "localhost".
        url = `${started.origin.replace("127.0.0.1", "localhost")}/src/__tests__/browser/passkeys.html`;
        browser = await launchChrome(chrome!);
        page = await browser.open(url, { width: 1280, height: 900, touch: false });
        api.callbackUrl = `${url}?code=approved`;
        await page.send("WebAuthn.enable", { enableUI: false });
        ({ authenticatorId } = await page.send<{ authenticatorId: string }>(
            "WebAuthn.addVirtualAuthenticator",
            {
                options: {
                    protocol: "ctap2",
                    transport: "internal",
                    hasResidentKey: true,
                    hasUserVerification: true,
                    isUserVerified: true,
                    automaticPresenceSimulation: true,
                },
            }
        ));
        await api.attach(page);
        // No dialog slides in under the pointer.
        await page.send("Emulation.setEmulatedMedia", {
            features: [{ name: "prefers-reduced-motion", value: "reduce" }],
        });
        // The first load compiles the app's screens, which is slow on a cold CI runner.
        await until("window.__go && true", "the harness to render", 120_000);
        await page.eval("localStorage.clear()");
    }, 180_000);

    afterAll(async () => {
        const bounded = (p: Promise<unknown> | undefined) =>
            Promise.race([p, new Promise((r) => setTimeout(r, 20_000))]).catch(() => undefined);
        page?.close();
        await bounded(browser?.close());
        await bounded(closeServer?.());
        vi.unstubAllEnvs();
    }, 60_000);

    // A failed step must not leave its kind of account to the next.
    beforeEach(() => {
        api.account = { hasPassword: true, twoStep: false };
    });

    it("adds a passkey in Settings: the password first, then the passkey", async () => {
        await go("/settings");
        await click(button("Add a passkey"));
        await confirmPassword();
        // Saved: the dialog to name it opens over the new row.
        const nameDialog = `document.querySelector('input[maxlength="64"]')?.closest('[role="dialog"]')`;
        await click(button("Cancel", nameDialog));
        await until(`document.querySelector('[data-testid="passkey-row"]')`);

        const made = await credentials();
        expect(made).toHaveLength(1);
        expect(made[0]).toMatchObject({ isResidentCredential: true, rpId: "localhost" });
        expect(api.passkeys.map((p) => p.credentialId)).toEqual([
            Buffer.from(made[0].credentialId, "base64").toString("base64url"),
        ]);
    }, 120_000);

    it("signs out, then signs in with the passkey button and nothing typed", async () => {
        await go("/jointeam");
        await click(button("Sign out"));
        await click(button("Sign in with a passkey"));
        await signedIn();
        expect(await gets()).toEqual(["modal"]);
        expect(api.callsTo("/user/signin/passkey/verify/").map((c) => c.status)).toEqual([200]);
        expect(api.callsTo("/user/signin/")).toEqual([]);
    }, 120_000);

    it("signs in from the email field's autofill (conditional UI)", async () => {
        const before = api.callsTo("/user/signin/passkey/verify/").length;
        await go("/signin", { autofill: true });
        // The virtual authenticator picks its passkey as a person would from the list. The
        // library only opens this request when a field asks for it (`autocomplete="… webauthn"`).
        await signedIn();
        expect(await gets()).toEqual(["conditional"]);
        const verified = api.callsTo("/user/signin/passkey/verify/").slice(before);
        expect(verified.map((c) => c.status)).toEqual([200]);
    }, 120_000);

    it("passes the second step with a passkey after the password", async () => {
        api.account.twoStep = true;
        await go("/signin");
        await until(`document.querySelector('input[autocomplete="username webauthn"]')`);
        await type('input[name="email"]', EMAIL);
        await type('input[name="password"]', PASSWORD);
        await click(`document.querySelector('button[type="submit"]')`);
        await click(button("Use a passkey instead"));
        await signedIn();
        expect(api.callsTo("/user/signin/mfa/passkey/").map((c) => c.status)).toEqual([200]);
    }, 120_000);

    it("asks an account with no password for its passkey before connecting an AI app", async () => {
        api.account.hasPassword = false;
        // A fresh load: the confirmation typed while adding the passkey is gone.
        await reload();
        await page.eval("localStorage.setItem('isSigningIn', 'yes')");
        await go("/oauth/consent?response_type=code&client_id=c&redirect_uri=r&code_challenge=x");
        await click(button("Allow"));
        await until(dialog);
        expect(await page.eval(`!!${dialog}.querySelector('input')`)).toBe(false);
        await click(button("Use a passkey", dialog));
        // The browser is sent back to the app.
        await until(`document.querySelector('[data-testid="app-callback"]')`);

        expect(api.callsTo("/user/confirm-passkey/").map((c) => c.status)).toEqual([200]);
        const decisions = api.callsTo("/mcp/oauth/consent/decision/");
        expect(decisions.map((c) => c.status)).toEqual([403, 200]);
        expect(api.callsTo("/user/confirm-password/")).toHaveLength(1); // the one from adding
    }, 120_000);

    it("removes it in Settings, confirmed with the passkey, and it then fails to sign in", async () => {
        // Still no password: Settings asks for the passkey, not for a new sign-in.
        api.account.hasPassword = false;
        const confirmed = api.callsTo("/user/confirm-passkey/").length;
        const [held] = await credentials();
        await reload();
        await go("/settings");
        await click(`document.querySelector('button[aria-label="Actions for Linux · Chrome"]')`);
        await click(button("Remove"));
        await click(button("Remove", removeDialog));
        // This load has no confirmation yet.
        await click(button("Use a passkey", dialog));
        await until(`!document.querySelector('[data-testid="passkey-row"]')`);
        expect(api.passkeys).toEqual([]);
        expect(api.callsTo("/user/confirm-passkey/").slice(confirmed)).toMatchObject([
            { status: 200 },
        ]);

        // The page told the password manager, so the authenticator dropped the passkey.
        await vi.waitFor(async () => expect(await credentials()).toEqual([]), { timeout: 20_000 });

        // A password manager that did not hear of the removal still offers the passkey.
        await page.send("WebAuthn.addCredential", { authenticatorId, credential: held });
        await go("/signin");
        await click(button("Sign in with a passkey"));
        await until(`document.body.innerText.includes(${JSON.stringify(FAILED)})`);
        expect(api.callsTo("/user/signin/passkey/verify/").at(-1)).toMatchObject({ status: 401 });
        expect(
            await page.eval("document.querySelector('[data-testid=\"signed-in\"]')")
        ).toBeNull();
    }, 120_000);
});
