// MIP-2992, MIP-3006: the security log words every event a person can see in the app language. A
// row with no entry in `settings.developer.securityLog.actions` falls back to the server's English
// label, silently.
//
// LISTED_ACTIONS mirrors genos-api's `SecurityAction`
// (origin/models/common/security_event_models.py): every value that can reach a team's log or a
// person's own log. A new value there goes here, or in the note below if it can reach neither.
//
// Not worded, because the row has no team and no person, so neither list returns it:
// alert.signin_spray, alert.ops_command_unlisted, operator.access_viewed, ops.command,
// ops.shell_opened, ops.shell_closed.
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SecurityEventRow } from "../components/layout/SecurityLogSection";
import { I18nProvider } from "../i18n/I18nProvider";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { LOCALE_STORAGE_KEY } from "../i18n/localeSource";

const LISTED_ACTIONS = [
    "signin.succeeded",
    "signin.failed",
    "signout",
    "session.refresh_reused",
    "session.renewals_crossed",
    "session.dropped_token_used",
    "session.phone_signed_out",
    "password.reset_requested",
    "password.reset",
    "recent_auth.failed",
    "mfa.enabled",
    "mfa.disabled",
    "mfa.failed",
    "mfa.recovery_used",
    "mfa.recovery_regenerated",
    "passkey.added",
    "passkey.removed",
    "passkey.renamed",
    "passkey.suspended",
    "passkey.resumed",
    "passkey.reauth",
    "api_key.created",
    "api_key.revoked",
    "api_key.used",
    "api_key.rejected",
    "mcp.connected",
    "mcp.updated",
    "mcp.used",
    "mcp.rejected",
    "mcp.destructive",
    "mcp.disconnected",
    "credential.suspended",
    "credential.resumed",
    "member.added",
    "member.removed",
    "role.changed",
    "owner.transferred",
    "invite.sent",
    "invite.revoked",
    "invite.accepted",
    "project.archived",
    "project.restored",
    "channel.archived",
    "channel.restored",
    "channel.deleted",
    "sample_data.removed",
    "data.force_deleted",
    "data.exported",
    "account.deleted",
    "webhook.created",
    "webhook.deleted",
    "webhook.paused",
    "oauth.connected",
    "oauth.disconnected",
    "alert.export",
    "alert.forbidden_burst",
    "alert.recent_auth_guessing",
    "alert.write_volume",
    "alert.read_volume",
    "operator.user_deactivated",
    "operator.api_key_revoked",
    "operator.team_keys_revoked",
    "operator.mcp_connection_revoked",
    "operator.team_connections_revoked",
    "operator.mfa_reset",
    "operator.internal_mark_changed",
    "operator.test_team_reset",
];
// `SecuritySource`, the chip at the end of a row.
const SOURCES = ["app", "api_key", "mcp", "agent", "system", "anonymous", "operator"];

type SecurityLog = { actions?: Record<string, string>; sources?: Record<string, string> };
type Catalog = { settings?: { developer?: { securityLog?: SecurityLog } } };
// The raw catalogs: the loader merges a missing key onto English, which would hide it.
const logOf = (catalog: unknown) => (catalog as Catalog).settings?.developer?.securityLog ?? {};

const english = logOf(en).actions ?? {};
const OTHERS = { ja, zh, es, fr, hi, ar };

describe("security log events", () => {
    it("English words exactly the events a person can see", () => {
        expect(Object.keys(english).sort()).toEqual([...LISTED_ACTIONS].sort());
        for (const action of LISTED_ACTIONS) {
            expect(english[action].trim(), action).toBeTruthy();
        }
    });

    it.each(Object.entries(OTHERS))("%s words each one in its own language", (_name, catalog) => {
        const own = logOf(catalog).actions ?? {};
        for (const action of LISTED_ACTIONS) {
            expect(own[action]?.trim(), action).toBeTruthy();
            expect(own[action], action).not.toBe(english[action]);
        }
    });

    it.each(Object.entries({ en, ...OTHERS }))("%s names every source", (_name, catalog) => {
        const own = logOf(catalog).sources ?? {};
        for (const source of SOURCES) {
            expect(own[source]?.trim(), source).toBeTruthy();
        }
    });

    afterEach(() => localStorage.removeItem(LOCALE_STORAGE_KEY));

    it("shows the Japanese wording, not the server's English", async () => {
        localStorage.setItem(LOCALE_STORAGE_KEY, "ja");
        render(
            <I18nProvider>
                <SecurityEventRow
                    event={{
                        id: 1,
                        createdAt: "2026-12-07T10:00:00Z",
                        action: "operator.api_key_revoked",
                        actionLabel: "Operator: API key revoked",
                        source: "operator",
                        actorId: null,
                        actorLabel: "Ken",
                        targetType: "api_key",
                        targetId: "1",
                        targetLabel: "CI key",
                        apiKeyId: null,
                        ip: null,
                        userAgent: "",
                        metadata: {},
                    }}
                />
            </I18nProvider>
        );
        expect(await screen.findByText("サポートが API キーを取り消し")).toBeInTheDocument();
        // Its own bidi island, so it keeps its place after a right-to-left label.
        expect(screen.getByText("CI key").tagName).toBe("BDI");
        // The source chip, and the actor line: a support row is worded by its source (MIP-3023).
        expect(screen.getAllByText("サポート")).toHaveLength(2);
        expect(screen.queryByText("Operator: API key revoked")).not.toBeInTheDocument();
        expect(screen.queryByText("operator")).not.toBeInTheDocument();
    });
});
