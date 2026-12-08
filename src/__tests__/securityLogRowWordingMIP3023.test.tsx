// MIP-3023: three details of a security log row.
//
//  - `member.removed` is one event for a leave and a removal; the row says which in
//    `metadata.via`, so it must not read "Member left" for a removal.
//  - A support row (source `operator`) is worded "Support", never by the label it is stored
//    with (`operator:<system user>`).
//  - An AI app's delete request (`mcp.destructive`) says whether it ran, failed or was refused
//    (`metadata.outcome`).
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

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
import type { SecurityEvent } from "../services/developerApi";

const row = (over: Partial<SecurityEvent>): SecurityEvent => ({
    id: 1,
    createdAt: "2026-12-08T10:00:00Z",
    action: "member.removed",
    actionLabel: "Member removed or left",
    actorId: "u1",
    actorLabel: "owner@example.com",
    targetType: "user",
    targetId: "u2",
    targetLabel: "b***@example.com",
    source: "app",
    apiKeyId: null,
    ip: null,
    userAgent: "",
    metadata: {},
    ...over,
});

const show = async (event: SecurityEvent, locale = "en") => {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    const view = render(
        <I18nProvider>
            <SecurityEventRow event={event} />
        </I18nProvider>
    );
    // The row is drawn once the catalog of the locale is in.
    await screen.findByTestId("security-event");
    return view;
};
const title = () => screen.getByTestId("security-event").querySelector("[class*=title-sm]");

beforeEach(() => localStorage.removeItem(LOCALE_STORAGE_KEY));
afterEach(() => localStorage.removeItem(LOCALE_STORAGE_KEY));

describe("a member.removed row says what happened", () => {
    it.each([
        ["left", "Member left"],
        ["removed", "Member removed"],
        ["account_deleted", "Member left (account deleted)"],
    ])("via %s reads %s", async (via, words) => {
        await show(row({ metadata: { via } }));
        // Exactly: "Member removed or left" also contains "Member removed".
        expect(title()?.textContent).toBe(`${words} — b***@example.com`);
    });

    it.each([
        ["no metadata at all", {}],
        ["a via that is not one it knows", { via: "something_new" }],
        ["a via that is not a string", { via: 7 }],
        ["a via that names a member of Object.prototype", { via: "constructor" }],
        ["a via of __proto__", { via: "__proto__" }],
    ])("keeps the wording that fits both for %s", async (_, metadata) => {
        await show(row({ metadata }));
        expect(title()?.textContent).toBe("Member removed or left — b***@example.com");
    });

    it.each([
        ["team", "Member removed from the team"],
        ["project", "Member removed from a project"],
        ["chat", "Member removed from a group chat"],
    ])("a removal from the %s says so", async (scope, words) => {
        await show(row({ metadata: { via: "removed", scope } }));
        expect(title()?.textContent).toBe(`${words} — b***@example.com`);
    });

    it("a removal a mention group's link caused is a removal, worded by its scope", async () => {
        await show(row({ metadata: { via: "group_link", scope: "project", project_id: 3 } }));
        expect(title()?.textContent).toBe("Member removed from a project — b***@example.com");
    });

    it.each([
        ["no scope", { via: "removed" }],
        ["a scope it does not know", { via: "removed", scope: "galaxy" }],
        ["a scope that is not a string", { via: "removed", scope: 3 }],
        [
            "a scope named like a member of Object.prototype",
            { via: "removed", scope: "constructor" },
        ],
        ["a scope of __proto__", { via: "removed", scope: "__proto__" }],
    ])("a removal with %s is just a removal", async (_, metadata) => {
        await show(row({ metadata }));
        expect(title()?.textContent).toBe("Member removed — b***@example.com");
    });

    it("a scope means nothing to someone who left, or whose account was deleted", async () => {
        const left = await show(row({ metadata: { via: "left", scope: "project" } }));
        expect(title()?.textContent).toBe("Member left — b***@example.com");
        left.unmount();
        await show(row({ metadata: { via: "account_deleted", scope: "chat" } }));
        expect(title()?.textContent).toBe("Member left (account deleted) — b***@example.com");
    });

    it("a scope with no via is not enough to word a row", async () => {
        await show(row({ metadata: { scope: "project" } }));
        expect(title()?.textContent).toBe("Member removed or left — b***@example.com");
    });

    it("says the scope in the app language", async () => {
        await show(row({ metadata: { via: "removed", scope: "project" } }), "ja");
        expect(title()?.textContent).toContain("プロジェクトからメンバーを削除");
    });

    it("reads the metadata of THIS row only, and only for member.removed", async () => {
        await show(
            row({ action: "member.added", actionLabel: "Member added", metadata: { via: "left" } })
        );
        expect(title()?.textContent).toContain("Member added");
        expect(title()?.textContent).not.toContain("Member left");
    });
});

describe("a support row is worded by its source", () => {
    it("shows Support, not the stored label, whatever the API sends", async () => {
        await show(
            row({
                action: "operator.team_keys_revoked",
                actionLabel: "Operator: team API keys revoked",
                source: "operator",
                actorId: null,
                actorLabel: "operator:ken.operator",
            })
        );
        const line = screen.getByTestId("security-event").textContent ?? "";
        expect(line).not.toContain("operator:ken.operator");
        expect(line).not.toContain("ken.operator");
        // The actor line and the source chip.
        expect(screen.getAllByText("Support")).toHaveLength(2);
    });

    it("shows Support when the API has already left the label out", async () => {
        await show(
            row({
                action: "operator.mfa_reset",
                actionLabel: "Operator: two-factor reset",
                source: "operator",
                actorId: null,
                actorLabel: "",
                metadata: {},
            })
        );
        expect(screen.getAllByText("Support")).toHaveLength(2);
        expect(screen.queryByText("Someone")).not.toBeInTheDocument();
    });

    it("is in the app language", async () => {
        await show(
            row({ action: "operator.mfa_reset", source: "operator", actorLabel: "" }),
            "ja"
        );
        expect(screen.getAllByText("サポート")).toHaveLength(2);
    });

    it("leaves every other source as it was: the label, or Someone when there is none", async () => {
        const { unmount } = await show(row({ actorLabel: "owner@example.com" }));
        expect(screen.getByText("owner@example.com")).toBeInTheDocument();
        unmount();
        await show(row({ actorLabel: "" }));
        expect(screen.getByText("Someone")).toBeInTheDocument();
    });

    it("is decided by the source, not by what the label looks like", async () => {
        await show(row({ source: "anonymous", actorLabel: "operator:someone" }));
        expect(screen.getByText("operator:someone")).toBeInTheDocument();
    });
});

describe("an AI app's delete request says how it ended", () => {
    const destructive = (metadata: Record<string, unknown>) =>
        row({
            action: "mcp.destructive",
            actionLabel: "AI app destructive call",
            source: "mcp",
            targetLabel: "Claude Desktop",
            metadata,
        });

    it.each([
        ["done", "done"],
        ["failed", "failed"],
        ["refused", "refused"],
    ])("outcome %s reads %s, after the label", async (outcome, word) => {
        await show(destructive({ tool: "delete_task", outcome }));
        expect(title()?.textContent).toMatch(new RegExp(`Claude Desktop.*${word}$`));
    });

    it("a refused request does not read like a done one", async () => {
        const refused = await show(destructive({ outcome: "refused" }));
        const refusedText = title()?.textContent;
        refused.unmount();
        await show(destructive({ outcome: "done" }));
        expect(title()?.textContent).not.toBe(refusedText);
    });

    it.each([
        ["no outcome", {}],
        ["an outcome it does not know", { outcome: "queued" }],
        ["an outcome that is not a string", { outcome: 1 }],
        ["an outcome named like a member of Object.prototype", { outcome: "toString" }],
    ])("adds nothing for %s", async (_, metadata) => {
        await show(destructive(metadata));
        expect(title()?.textContent).toBe("Delete or access change requested — Claude Desktop");
    });

    it("is only for this action: another row with an outcome in its metadata shows none", async () => {
        await show(
            row({ action: "mcp.used", actionLabel: "AI app used", metadata: { outcome: "done" } })
        );
        // The label and its target, and nothing after them.
        expect(title()?.textContent).toBe("AI app used — b***@example.com");
    });

    it("is in the app language", async () => {
        await show(destructive({ outcome: "refused" }), "ja");
        expect(title()?.textContent).toContain("拒否");
    });
});

describe("the new wording is in every language", () => {
    type Wording = {
        memberVariants?: Record<string, string>;
        outcomes?: Record<string, string>;
        actions?: Record<string, string>;
    };
    type Catalog = { settings?: { developer?: { securityLog?: Wording } } };
    // The raw catalogs: the loader merges a missing key onto English, which would hide it.
    const logOf = (catalog: unknown): Wording =>
        (catalog as Catalog).settings?.developer?.securityLog ?? {};
    const english = logOf(en);

    it("English has them all", () => {
        expect(Object.keys(english.memberVariants ?? {}).sort()).toEqual([
            "accountDeleted",
            "left",
            "removed",
            "removedFromChat",
            "removedFromProject",
            "removedFromTeam",
        ]);
        expect(Object.keys(english.outcomes ?? {}).sort()).toEqual(["done", "failed", "refused"]);
    });

    it.each(Object.entries({ ja, zh, es, fr, hi, ar }))(
        "%s words each in its own language, and keeps the six member wordings apart",
        (_name, catalog) => {
            const own = logOf(catalog);
            for (const group of ["memberVariants", "outcomes"] as const) {
                for (const key of Object.keys(english[group] ?? {})) {
                    const value = own[group]?.[key];
                    expect(value?.trim(), `${group}.${key}`).toBeTruthy();
                    expect(value, `${group}.${key}`).not.toBe(english[group]?.[key]);
                }
            }
            const members = Object.values(own.memberVariants ?? {});
            expect(new Set(members).size).toBe(6);
            // The wording for a row with no `via` is not the same as any one of them.
            expect(members).not.toContain(own.actions?.["member.removed"]);
        }
    );
});
