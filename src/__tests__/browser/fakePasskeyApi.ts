/**
 * The server half of the passkey screens, for the real-browser test: the same routes, bodies,
 * status codes and refusal codes as genos-api (`passkey_views.py`, `passkey_signin_views.py`,
 * `recent_auth.py`), answered from the DevTools `Fetch` domain.
 *
 * It VERIFIES NO CRYPTOGRAPHY: no signature, public key, rpId hash or counter. It knows a passkey
 * by its credential id, spends each challenge once for the purpose it was issued for, and checks
 * that the browser's answer names that challenge and this page, so a screen that mixes two
 * challenges up still fails. What the real server refuses is proven by genos-api's own tests.
 */
import { randomBytes } from "node:crypto";

import type { Page } from "./realBrowser";

export const EMAIL = "ada@example.com";
export const PASSWORD = "correct horse battery staple";
const RP_ID = "localhost";

type Json = Record<string, unknown>;
type Credential = { id: string; type: string; response: Json };
type Purpose = "register" | "signin" | "second_step" | "reauth";
type Passkey = { id: string; credentialId: string; label: string; lastUsedAt: string | null };

export type Call = { method: string; path: string; body: Json; status: number };

const b64 = () => randomBytes(32).toString("base64url");

export class FakePasskeyApi {
    /** What kind of account is signing in; the test sets these per step. */
    account = { hasPassword: true, twoStep: false };
    passkeys: Passkey[] = [];
    calls: Call[] = [];
    /** Where an approved AI app sends the browser back to. */
    callbackUrl = "";

    private readonly challenges = new Map<string, { purpose: Purpose; challenge: string }>();
    private readonly recentTokens = new Set<string>();
    private readonly userHandle = b64();

    callsTo(path: string) {
        return this.calls.filter((c) => c.path === path);
    }

    /** Answers every XHR the page makes. */
    async attach(page: Page) {
        page.on((method, params) => {
            if (method !== "Fetch.requestPaused") return;
            const { requestId, request } = params as {
                requestId: string;
                request: { url: string; method: string; postData?: string };
            };
            const path = new URL(request.url).pathname.replace(/^.*?(?=\/(user|mcp)\/)/, "");
            const body = request.postData ? (JSON.parse(request.postData) as Json) : {};
            const [status, data] = this.answer(request.method, path, body);
            this.calls.push({ method: request.method, path, body, status });
            void page.send("Fetch.fulfillRequest", {
                requestId,
                responseCode: status,
                responseHeaders: [{ name: "Content-Type", value: "application/json" }],
                body: Buffer.from(data === null ? "" : JSON.stringify(data)).toString("base64"),
            });
        });
        await page.send("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "XHR" }] });
    }

    private challenge(purpose: Purpose) {
        const id = b64();
        const challenge = b64();
        this.challenges.set(id, { purpose, challenge });
        return { id, challenge };
    }

    /** Takes the challenge `body` names, and says whether the credential answers that one. */
    private spend(body: Json, purpose: Purpose) {
        const issued = this.challenges.get(String(body.challenge_id));
        this.challenges.delete(String(body.challenge_id));
        const clientData = (body.credential as Credential | undefined)?.response.clientDataJSON;
        if (issued?.purpose !== purpose || typeof clientData !== "string") return false;
        const answer = JSON.parse(Buffer.from(clientData, "base64url").toString()) as Json;
        return (
            answer.challenge === issued.challenge &&
            answer.type === (purpose === "register" ? "webauthn.create" : "webauthn.get") &&
            answer.origin === new URL(this.callbackUrl).origin
        );
    }

    private requestOptions(purpose: Purpose): [number, Json] {
        const { id, challenge } = this.challenge(purpose);
        // Sign-in names no account; the other two ask for this person's own passkeys.
        const allowCredentials =
            purpose === "signin"
                ? []
                : this.passkeys.map((p) => ({ id: p.credentialId, type: "public-key" }));
        const publicKey = {
            challenge,
            rpId: RP_ID,
            allowCredentials,
            userVerification: "required",
            timeout: 300_000,
        };
        return [200, { challenge_id: id, publicKey }];
    }

    private use(body: Json, purpose: Purpose): boolean {
        const credential = body.credential as Credential | undefined;
        const row = this.passkeys.find((p) => p.credentialId === credential?.id);
        if (!this.spend(body, purpose) || !row) return false;
        row.lastUsedAt = new Date().toISOString();
        return true;
    }

    private session(): [number, Json] {
        return [
            200,
            {
                access: "access-token",
                refresh: "refresh-token",
                username: "Ada",
                user_id: "00000000-0000-4000-8000-000000000001",
                email: EMAIL,
            },
        ];
    }

    private recentRefusal(body: Json): [number, Json] | null {
        if (this.recentTokens.has(String(body.recent_auth_token))) return null;
        const code = this.account.hasPassword
            ? "recent_auth_required"
            : this.passkeys.length
              ? "recent_passkey_required"
              : "recent_signin_required";
        return [403, { code, error: "Confirm it's you." }];
    }

    private recentToken(): [number, Json] {
        const token = b64();
        this.recentTokens.add(token);
        return [200, { required: true, recent_auth_token: token, expires_in: 600 }];
    }

    private serialize(p: Passkey) {
        return {
            id: p.id,
            label: p.label,
            created_at: new Date().toISOString(),
            last_used_at: p.lastUsedAt,
            synced: false,
            suspended: false,
        };
    }

    private answer(method: string, path: string, body: Json): [number, Json | Json[] | null] {
        const notAccepted: [number, Json] = [401, { code: "passkey_not_accepted" }];
        switch (`${method} ${path}`) {
            case "GET /user/mfa/":
                return [
                    200,
                    { enabled: this.account.twoStep, eligible: this.account.hasPassword },
                ];
            case "GET /user/passkeys/":
                return [200, this.passkeys.map((p) => this.serialize(p))];
            case "POST /user/confirm-password/":
                if (!this.account.hasPassword) return [200, { required: false }];
                return body.password === PASSWORD
                    ? this.recentToken()
                    : [403, { error: "Wrong password." }];
            case "POST /user/passkeys/register/options/": {
                const refused = this.recentRefusal(body);
                if (refused) return refused;
                const { id, challenge } = this.challenge("register");
                const publicKey = {
                    challenge,
                    rp: { id: RP_ID, name: "Genos" },
                    user: { id: this.userHandle, name: EMAIL, displayName: "Ada" },
                    pubKeyCredParams: [-7, -8, -257].map((alg) => ({ alg, type: "public-key" })),
                    excludeCredentials: this.passkeys.map((p) => ({
                        id: p.credentialId,
                        type: "public-key",
                    })),
                    authenticatorSelection: {
                        residentKey: "required",
                        userVerification: "required",
                    },
                    attestation: "none",
                    timeout: 300_000,
                };
                return [200, { challenge_id: id, publicKey }];
            }
            case "POST /user/passkeys/register/verify/": {
                if (!this.spend(body, "register")) {
                    return [400, { code: "passkey_challenge_invalid" }];
                }
                const row = {
                    id: crypto.randomUUID(),
                    credentialId: (body.credential as Credential).id,
                    label: "Linux · Chrome",
                    lastUsedAt: null,
                };
                this.passkeys.push(row);
                return [201, this.serialize(row)];
            }
            case "POST /user/signin/":
                if (body.password !== PASSWORD) return [401, { detail: "No active account" }];
                return this.account.twoStep
                    ? [
                          200,
                          {
                              mfa_required: true,
                              mfa_token: "pending-token",
                              methods: this.passkeys.length ? ["totp", "passkey"] : ["totp"],
                          },
                      ]
                    : this.session();
            case "POST /user/signin/passkey/options/":
                return this.requestOptions("signin");
            case "POST /user/signin/passkey/verify/":
                return this.use(body, "signin") ? this.session() : notAccepted;
            case "POST /user/signin/mfa/passkey/options/":
                return body.mfa_token === "pending-token"
                    ? this.requestOptions("second_step")
                    : [401, { code: "mfa_token_invalid" }];
            case "POST /user/signin/mfa/passkey/":
                return body.mfa_token === "pending-token" && this.use(body, "second_step")
                    ? this.session()
                    : notAccepted;
            case "POST /user/passkeys/reauth/options/":
                return this.passkeys.length
                    ? this.requestOptions("reauth")
                    : [400, { code: "passkey_unavailable_for_account" }];
            case "POST /user/confirm-passkey/":
                return this.use(body, "reauth") ? this.recentToken() : notAccepted;
            case "POST /mcp/oauth/consent/context/":
                return [
                    200,
                    {
                        client: {
                            name: "Test AI app",
                            kind: "metadata_document",
                            host: "localhost",
                            url: "https://app.example.com/client.json",
                            redirectHost: "localhost",
                        },
                        scopes: [{ name: "mcp:read", description: "Read" }],
                        teams: [{ id: "team-1", name: "Engineering" }],
                        planAllowed: true,
                        existing: null,
                    },
                ];
            case "POST /mcp/oauth/consent/decision/":
                return this.recentRefusal(body) ?? [200, { redirect_to: this.callbackUrl }];
        }
        const removed = method === "DELETE" && /^\/user\/passkeys\/([^/]+)\/$/.exec(path);
        if (removed) {
            const refused = this.recentRefusal(body);
            if (refused) return refused;
            this.passkeys = this.passkeys.filter((p) => p.id !== removed[1]);
            const accepted = {
                rpId: RP_ID,
                userId: this.userHandle,
                allAcceptedCredentialIds: this.passkeys.map((p) => p.credentialId),
            };
            return [200, { accepted }];
        }
        return [404, { detail: "Not found." }];
    }
}
