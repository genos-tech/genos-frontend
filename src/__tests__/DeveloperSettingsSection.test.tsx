import { CssVarsProvider } from "@mui/joy/styles";
import { act, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DeveloperSettingsSection } from "../components/layout/DeveloperSettingsSection";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

const confirmPassword = vi.fn();
vi.mock("../services/recentAuth", async () => ({
    ...(await vi.importActual<typeof import("../services/recentAuth")>("../services/recentAuth")),
    confirmPassword: (...a: unknown[]) => confirmPassword(...a),
}));

const listApiKeys = vi.fn();
const createApiKey = vi.fn();
const revokeApiKey = vi.fn();
const resumeApiKey = vi.fn();
const renameApiKey = vi.fn();
const listTeamApiKeys = vi.fn();
const revokeTeamApiKey = vi.fn();
const listTeamSecurityEvents = vi.fn();
const listWebhooks = vi.fn();
const createWebhook = vi.fn();
const deleteWebhook = vi.fn();

vi.mock("../services/developerApi", async () => {
    const actual = await vi.importActual<typeof import("../services/developerApi")>(
        "../services/developerApi"
    );
    return {
        ...actual,
        listApiKeys: (...a: unknown[]) => listApiKeys(...a),
        createApiKey: (...a: unknown[]) => createApiKey(...a),
        revokeApiKey: (...a: unknown[]) => revokeApiKey(...a),
        resumeApiKey: (...a: unknown[]) => resumeApiKey(...a),
        renameApiKey: (...a: unknown[]) => renameApiKey(...a),
        listTeamApiKeys: (...a: unknown[]) => listTeamApiKeys(...a),
        revokeTeamApiKey: (...a: unknown[]) => revokeTeamApiKey(...a),
        listTeamSecurityEvents: (...a: unknown[]) => listTeamSecurityEvents(...a),
        listWebhooks: (...a: unknown[]) => listWebhooks(...a),
        createWebhook: (...a: unknown[]) => createWebhook(...a),
        deleteWebhook: (...a: unknown[]) => deleteWebhook(...a),
    };
});

// `AppTooltip` calls `useColorScheme`, which throws outside a
// CssVarsProvider. The real app always has one above Settings.
const render = (ui: React.ReactElement) => rtlRender(<CssVarsProvider>{ui}</CssVarsProvider>);

const KEY = {
    id: "k1",
    name: "CI bot",
    prefix: "gnos_abcdef",
    scope: "read" as const,
    allowDestructive: false,
    teamId: null,
    lastUsedAt: null,
    expiresAt: null,
    createdAt: "2026-08-02T00:00:00Z",
};

const TEAM_KEY = {
    ...KEY,
    id: "tk1",
    name: "Deploy bot",
    prefix: "gnos_teamkey",
    teamId: "t1",
    expiresAt: "2027-01-15T00:00:00Z",
    userId: "u2",
    userName: "Editor Ed",
    userEmail: "ed@example.com",
};

describe("DeveloperSettingsSection", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        listApiKeys.mockResolvedValue([]);
        listWebhooks.mockResolvedValue([]);
        // Not the owner — the server's 404, which is the common case.
        listTeamApiKeys.mockResolvedValue(null);
        listTeamSecurityEvents.mockResolvedValue(null);
    });

    it("lists existing keys by prefix, never by value", async () => {
        listApiKeys.mockResolvedValue([KEY]);
        render(<DeveloperSettingsSection teamId="t1" />);
        await waitFor(() => expect(screen.getByText("CI bot")).toBeInTheDocument());
        // The full key does not exist client-side at all after creation.
        expect(screen.getByText(/gnos_abcdef/)).toBeInTheDocument();
    });

    /**
     * The load-bearing behaviour of this panel. Both secrets are shown
     * exactly once and cannot be recovered, so the UI must present the
     * plaintext and say so — and must not keep showing it afterwards,
     * which would teach people it can be retrieved.
     */
    it("shows a new API key once, with a warning, and hides it on dismiss", async () => {
        const user = userEvent.setup();
        createApiKey.mockResolvedValue({
            status: "created",
            key: "gnos_THE_ONLY_TIME",
            created: KEY,
        });
        render(<DeveloperSettingsSection teamId="t1" />);

        await user.type(screen.getByPlaceholderText(/What uses this key/i), "CI bot");
        await user.click(screen.getByRole("button", { name: /Create key/i }));

        const shown = await screen.findByDisplayValue("gnos_THE_ONLY_TIME");
        expect(shown).toBeInTheDocument();
        expect(screen.getByText(/only time it will be shown/i)).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /I've saved it/i }));
        expect(screen.queryByDisplayValue("gnos_THE_ONLY_TIME")).not.toBeInTheDocument();
    });

    it("copies the one-shot API key and shows 'Copied!' on the button", async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        createApiKey.mockResolvedValue({
            status: "created",
            key: "gnos_THE_ONLY_TIME",
            created: KEY,
        });
        render(<DeveloperSettingsSection teamId="t1" />);
        await user.type(screen.getByPlaceholderText(/What uses this key/i), "CI bot");
        await user.click(screen.getByRole("button", { name: /Create key/i }));
        await screen.findByDisplayValue("gnos_THE_ONLY_TIME");

        const copy = screen.getByRole("button", { name: "Copy API key" });
        await user.click(copy);
        expect(writeText).toHaveBeenCalledWith("gnos_THE_ONLY_TIME");
        // On the button itself: its tooltip says the same, and on a slow machine it is open by
        // now, so a lookup on the whole page finds the words twice (MIP-4146).
        await waitFor(() => expect(copy).toHaveTextContent("Copied!"));
        expect(within(copy).getByTestId("CheckRoundedIcon")).toBeInTheDocument();
    });

    it("puts a copy button on each webhook URL", async () => {
        const user = userEvent.setup();
        const writeText = vi.spyOn(navigator.clipboard, "writeText");
        listWebhooks.mockResolvedValue([
            {
                id: "w1",
                url: "https://x.example/h",
                description: "",
                events: ["task.created"],
                isActive: true,
                consecutiveFailures: 0,
                disabledAt: null,
                createdAt: "2026-08-02T00:00:00Z",
            },
        ]);
        render(<DeveloperSettingsSection teamId="t1" />);
        await user.click(await screen.findByRole("button", { name: "Copy webhook URL" }));
        expect(writeText).toHaveBeenCalledWith("https://x.example/h");
    });

    it("shows a new webhook secret once", async () => {
        const user = userEvent.setup();
        createWebhook.mockResolvedValue({
            status: "created",
            secret: "whsec_ONE_SHOT",
            created: {
                id: "w1",
                url: "https://x.example/h",
                description: "",
                events: ["task.created"],
                isActive: true,
                consecutiveFailures: 0,
                disabledAt: null,
                createdAt: "2026-08-02T00:00:00Z",
            },
        });
        render(<DeveloperSettingsSection teamId="t1" />);

        await user.type(
            await screen.findByPlaceholderText(/your-app\.example\.com/i),
            "https://x.example/h"
        );
        await user.click(screen.getByRole("button", { name: /Add webhook/i }));

        expect(await screen.findByDisplayValue("whsec_ONE_SHOT")).toBeInTheDocument();
    });

    /**
     * The server's URL rules are specific ("must resolve to a public
     * address"), and the person reading the message is the one who typed
     * the URL. Replacing it with a generic failure is the difference
     * between them fixing their tunnel and filing a bug against us.
     */
    it("surfaces the server's URL rejection verbatim", async () => {
        const user = userEvent.setup();
        createWebhook.mockResolvedValue({
            status: "invalid",
            message:
                "Webhook URL must resolve to a public address (private, loopback and link-local ranges are refused).",
        });
        render(<DeveloperSettingsSection teamId="t1" />);

        await user.type(
            await screen.findByPlaceholderText(/your-app\.example\.com/i),
            "https://localhost/h"
        );
        await user.click(screen.getByRole("button", { name: /Add webhook/i }));

        expect(await screen.findByText(/must resolve to a public address/i)).toBeInTheDocument();
    });

    // The plan's count of webhook endpoints (MIP-1960): the API answers 429 `plan_limit`, and the
    // page words it itself, from the two numbers, not from the API's English sentence.
    it("says the team's plan count in its own words when the limit is reached", async () => {
        const user = userEvent.setup();
        createWebhook.mockResolvedValue({ status: "limit", limit: 3, used: 3 });
        render(<DeveloperSettingsSection teamId="t1" />);
        await user.type(
            await screen.findByPlaceholderText(/your-app\.example\.com/i),
            "https://x.example/h"
        );
        await user.click(screen.getByRole("button", { name: /Add webhook/i }));
        expect(
            await screen.findByText(/plan allows 3 webhooks, and it has 3/i)
        ).toBeInTheDocument();
    });

    it("says webhooks are not in the plan when the limit is zero", async () => {
        const user = userEvent.setup();
        createWebhook.mockResolvedValue({ status: "limit", limit: 0, used: 0 });
        render(<DeveloperSettingsSection teamId="t1" />);
        await user.type(
            await screen.findByPlaceholderText(/your-app\.example\.com/i),
            "https://x.example/h"
        );
        await user.click(screen.getByRole("button", { name: /Add webhook/i }));
        expect(
            await screen.findByText(/aren't included in your team's plan/i)
        ).toBeInTheDocument();
    });

    it("explains a disabled endpoint rather than just hiding it", async () => {
        listWebhooks.mockResolvedValue([
            {
                id: "w1",
                url: "https://dead.example/h",
                description: "",
                events: ["task.created"],
                isActive: false,
                consecutiveFailures: 10,
                disabledAt: "2026-08-02T00:00:00Z",
                createdAt: "2026-08-02T00:00:00Z",
            },
        ]);
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(await screen.findByText(/Disabled after repeated failures/i)).toBeInTheDocument();
    });

    // Why a webhook is paused (MIP-4309): support's switch-off must not read as the maker leaving.
    const paused = (pausedBy: "support" | "maker" | null) => ({
        id: "w1",
        url: "https://x.example/h",
        description: "",
        events: ["task.created"],
        isActive: false,
        consecutiveFailures: 0,
        disabledAt: "2027-01-02T00:00:00Z",
        pausedBy,
        createdAt: "2027-01-01T00:00:00Z",
    });

    it.each([
        ["support", /Genos support switched this off/, /no longer manages this team/],
        ["maker", /no longer manages this team/, /Genos support switched this off/],
    ] as const)("says why a webhook paused by %s is off, on a tap", async (by, shown, other) => {
        const user = userEvent.setup();
        listWebhooks.mockResolvedValue([paused(by)]);
        render(<DeveloperSettingsSection teamId="t1" />);
        await user.pointer({
            keys: "[TouchA]",
            target: await screen.findByRole("button", { name: /Paused|switched|no longer/ }),
        });
        expect(await screen.findByRole("tooltip")).toHaveTextContent(shown);
        expect(screen.queryByText(other)).not.toBeInTheDocument();
    });

    it("gives no reason when nothing recorded one", async () => {
        listWebhooks.mockResolvedValue([paused(null)]);
        render(<DeveloperSettingsSection teamId="t1" />);
        const chip = await screen.findByText("Paused");
        expect(chip.closest("button")).toBeNull();
        expect(screen.queryByText(/no longer manages this team/)).not.toBeInTheDocument();
    });

    // MIP-4313: the server refuses a member's webhook list with a 403.
    it("shows a member who can add a webhook, and no form they cannot use", async () => {
        listWebhooks.mockResolvedValue("forbidden");
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(
            await screen.findByText("Only a team owner or editor can add a webhook.")
        ).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
        expect(screen.queryByText("No webhooks yet.")).toBeNull();
    });

    it("shows the form to somebody who may add one, once the list has answered", async () => {
        let answer: (rows: unknown[]) => void = () => {};
        listWebhooks.mockReturnValue(new Promise((done) => (answer = done)));
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(screen.queryByRole("button", { name: "Add webhook" })).toBeNull();
        answer([]);
        expect(await screen.findByRole("button", { name: "Add webhook" })).toBeInTheDocument();
        expect(screen.queryByText("Only a team owner or editor can add a webhook.")).toBeNull();
    });

    it("keeps the team shown now when the team before answers late", async () => {
        let answerBefore: (rows: "forbidden") => void = () => {};
        listWebhooks.mockReturnValueOnce(new Promise((done) => (answerBefore = done)));
        const view = render(<DeveloperSettingsSection teamId="t1" />);
        view.rerender(
            <CssVarsProvider>
                <DeveloperSettingsSection teamId="t2" />
            </CssVarsProvider>
        );
        expect(await screen.findByRole("button", { name: "Add webhook" })).toBeInTheDocument();
        await act(async () => answerBefore("forbidden"));
        expect(screen.getByRole("button", { name: "Add webhook" })).toBeInTheDocument();
    });

    it("does not try to load webhooks without a team", async () => {
        render(<DeveloperSettingsSection teamId={null} />);
        await waitFor(() => expect(listApiKeys).toHaveBeenCalled());
        expect(listWebhooks).not.toHaveBeenCalled();
        expect(listTeamApiKeys).not.toHaveBeenCalled();
    });

    /**
     * Every key expires now. The form must send a lifetime — 90 days
     * unless the person picks another — and offer no "never".
     */
    it("creates a key with the 90-day default lifetime", async () => {
        const user = userEvent.setup();
        createApiKey.mockResolvedValue({ status: "created", key: "gnos_X", created: KEY });
        render(<DeveloperSettingsSection teamId="t1" />);

        await user.type(screen.getByPlaceholderText(/What uses this key/i), "CI bot");
        await user.click(screen.getByRole("button", { name: /Create key/i }));

        await waitFor(() =>
            expect(createApiKey).toHaveBeenCalledWith("tok", {
                name: "CI bot",
                scope: "read",
                expiresInDays: 90,
            })
        );
    });

    it("creates a key with the lifetime the person picks", async () => {
        const user = userEvent.setup();
        createApiKey.mockResolvedValue({ status: "created", key: "gnos_X", created: KEY });
        render(<DeveloperSettingsSection teamId="t1" />);

        await user.click(screen.getByRole("combobox", { name: /Expires after/i }));
        const options = screen.getAllByRole("option").map((o) => o.textContent);
        expect(options).toEqual(["30 days", "90 days", "180 days", "365 days"]);
        await user.click(screen.getByRole("option", { name: "365 days" }));

        await user.type(screen.getByPlaceholderText(/What uses this key/i), "CI bot");
        await user.click(screen.getByRole("button", { name: /Create key/i }));

        await waitFor(() =>
            expect(createApiKey).toHaveBeenCalledWith(
                "tok",
                expect.objectContaining({ expiresInDays: 365 })
            )
        );
    });

    /**
     * The delete is the one call that can't be undone, and an instruction
     * planted in what a key reads can ask for it. So it is per key, asked
     * for at mint time, offered only where the server would accept it
     * (write keys), and never carried over.
     */
    describe("the can't-be-undone opt-in", () => {
        const ALLOW = /actions that can't be undone/i;
        const scopeSelect = () => screen.getAllByRole("combobox")[0];
        const pickScope = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
            await user.click(scopeSelect());
            await user.click(screen.getByRole("option", { name }));
        };

        it("is not offered on a read key", async () => {
            render(<DeveloperSettingsSection teamId="t1" />);
            await screen.findByText(/No API keys yet/i);
            expect(screen.queryByLabelText(ALLOW)).not.toBeInTheDocument();
        });

        it("names what it covers: what can't be undone, and what changes who has access", async () => {
            const user = userEvent.setup();
            render(<DeveloperSettingsSection teamId="t1" />);

            await pickScope(user, /Read & write/);
            expect(
                screen.getByLabelText(
                    /can't be undone or that change who has access \(deleting calendar events, milestones, sprints, notes and note folders; adding people to projects or approving their requests to join; sharing notes; calendar events with guests from outside the team\)/i
                )
            ).toBeInTheDocument();
        });

        it("is off on a write key unless ticked", async () => {
            const user = userEvent.setup();
            createApiKey.mockResolvedValue({ status: "created", key: "gnos_X", created: KEY });
            render(<DeveloperSettingsSection teamId="t1" />);

            await pickScope(user, /Read & write/);
            expect(screen.getByLabelText(ALLOW)).not.toBeChecked();
            await user.type(screen.getByPlaceholderText(/What uses this key/i), "CI bot");
            await user.click(screen.getByRole("button", { name: /Create key/i }));

            await waitFor(() => expect(createApiKey).toHaveBeenCalled());
            expect(createApiKey.mock.calls[0][1]).toEqual({
                name: "CI bot",
                scope: "write",
                expiresInDays: 90,
            });
        });

        it("sends the opt-in when ticked, then resets it for the next key", async () => {
            const user = userEvent.setup();
            createApiKey.mockResolvedValue({ status: "created", key: "gnos_X", created: KEY });
            render(<DeveloperSettingsSection teamId="t1" />);

            await pickScope(user, /Read & write/);
            await user.click(screen.getByLabelText(ALLOW));
            await user.type(screen.getByPlaceholderText(/What uses this key/i), "Ops bot");
            await user.click(screen.getByRole("button", { name: /Create key/i }));

            await waitFor(() =>
                expect(createApiKey).toHaveBeenCalledWith(
                    "tok",
                    expect.objectContaining({ scope: "write", allowDestructive: true })
                )
            );
            await screen.findByDisplayValue("gnos_X");
            expect(screen.getByLabelText(ALLOW)).not.toBeChecked();
        });

        it("is dropped when the key goes back to read", async () => {
            const user = userEvent.setup();
            createApiKey.mockResolvedValue({ status: "created", key: "gnos_X", created: KEY });
            render(<DeveloperSettingsSection teamId="t1" />);

            await pickScope(user, /Read & write/);
            await user.click(screen.getByLabelText(ALLOW));
            await pickScope(user, /^Read$/);
            expect(screen.queryByLabelText(ALLOW)).not.toBeInTheDocument();
            // Back to write: still off — the tick did not survive the trip.
            await pickScope(user, /Read & write/);
            expect(screen.getByLabelText(ALLOW)).not.toBeChecked();
        });

        it("marks the keys that have it, in both lists", async () => {
            listApiKeys.mockResolvedValue([
                { ...KEY, id: "k1", name: "Plain", scope: "write" },
                { ...KEY, id: "k2", name: "Deleter", scope: "write", allowDestructive: true },
            ]);
            listTeamApiKeys.mockResolvedValue([{ ...TEAM_KEY, allowDestructive: true }]);
            render(<DeveloperSettingsSection teamId="t1" />);

            await screen.findByText("Deleter");
            expect(screen.getAllByText("Can delete")).toHaveLength(2);
        });
    });

    it("says when each key expires, and flags one that never does", async () => {
        const later = new Date(Date.now() + 60 * 86_400_000).toISOString();
        listApiKeys.mockResolvedValue([
            { ...KEY, id: "k1", name: "Old key", expiresAt: null },
            { ...KEY, id: "k2", name: "New key", expiresAt: later },
        ]);
        render(<DeveloperSettingsSection teamId="t1" />);

        expect(await screen.findByText(/Never expires/i)).toBeInTheDocument();
        const date = new Date(later).toLocaleDateString("en");
        expect(screen.getByText(`Expires ${date}`)).toBeInTheDocument();
    });

    it("counts the days left in the last two weeks before a key expires (MIP-795)", async () => {
        const inDays = (n: number) => new Date(Date.now() + n * 86_400_000 - 60_000).toISOString();
        listApiKeys.mockResolvedValue([
            { ...KEY, id: "k1", name: "Soon", expiresAt: inDays(5) },
            { ...KEY, id: "k2", name: "Tomorrow", expiresAt: inDays(1) },
            { ...KEY, id: "k3", name: "Far", expiresAt: inDays(15) },
        ]);
        render(<DeveloperSettingsSection teamId="t1" />);

        expect(await screen.findByText("Expires in 5 days")).toBeInTheDocument();
        expect(screen.getByText("Expires in 1 day")).toBeInTheDocument();
        expect(screen.getByText(/^Expires \d/)).toBeInTheDocument(); // the far key keeps its date
        expect(screen.queryByText("Expires in 15 days")).not.toBeInTheDocument();
    });

    /**
     * The owner's view of every team key, including ones an editor made —
     * the list above shows the caller's own keys only.
     */
    it("shows the owner every team key, with who made it, and revokes one", async () => {
        const user = userEvent.setup();
        listTeamApiKeys.mockResolvedValueOnce([TEAM_KEY]).mockResolvedValue([]);
        revokeTeamApiKey.mockResolvedValue(true);
        render(<DeveloperSettingsSection teamId="t1" />);

        expect(await screen.findByText("Team API keys")).toBeInTheDocument();
        expect(listTeamApiKeys).toHaveBeenCalledWith("tok", "t1");
        expect(screen.getByText("Deploy bot")).toBeInTheDocument();
        expect(screen.getByText("Made by Editor Ed")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Revoke Deploy bot" }));
        // Revoking takes effect at once and has no undo, so it asks first (MIP-1301).
        const dialog = await screen.findByRole("alertdialog");
        expect(within(dialog).getByText("Revoke this API key?")).toBeInTheDocument();
        expect(within(dialog).getByText("Deploy bot")).toBeInTheDocument();
        expect(revokeTeamApiKey).not.toHaveBeenCalled();
        await user.click(within(dialog).getByRole("button", { name: "Revoke key" }));

        await waitFor(() => expect(revokeTeamApiKey).toHaveBeenCalledWith("tok", "t1", "tk1"));
        expect(revokeApiKey).not.toHaveBeenCalled();
        expect(await screen.findByText(/No team keys right now/i)).toBeInTheDocument();
    });

    /**
     * genos-api #836: an editor's list has no `userEmail` on any row. The holder
     * line falls back through name, then email, then a neutral label, and never
     * prints "undefined".
     */
    describe("a team key row without the holder's email", () => {
        const withoutEmail = (over: Record<string, unknown>) => {
            const { userEmail: _omit, ...rest } = TEAM_KEY;
            return { ...rest, ...over };
        };

        it("names the holder by userName when the email is absent", async () => {
            listTeamApiKeys.mockResolvedValue([withoutEmail({})]);
            render(<DeveloperSettingsSection teamId="t1" />);
            expect(await screen.findByText("Made by Editor Ed")).toBeInTheDocument();
        });

        it("says 'a team member' when neither name nor email is there", async () => {
            listTeamApiKeys.mockResolvedValue([withoutEmail({ userName: "" })]);
            render(<DeveloperSettingsSection teamId="t1" />);
            expect(await screen.findByText("Made by a team member")).toBeInTheDocument();
            expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
        });

        it("still falls back to the email for an owner's row with no name", async () => {
            listTeamApiKeys.mockResolvedValue([{ ...TEAM_KEY, userName: "" }]);
            render(<DeveloperSettingsSection teamId="t1" />);
            expect(await screen.findByText("Made by ed@example.com")).toBeInTheDocument();
        });
    });

    /**
     * MIP-1301: revoke and delete were one click on an icon. A revoked key and a
     * deleted webhook (its signing secret goes with it) cannot be brought back,
     * so each asks first, and Cancel must send nothing.
     */
    describe("asks before an irreversible removal", () => {
        const HOOK = {
            id: "w1",
            url: "https://x.example/hook",
            description: "",
            events: ["task.created"],
            isActive: true,
            consecutiveFailures: 0,
            disabledAt: null,
            createdAt: "2026-08-02T00:00:00Z",
        };

        it("a personal key: Cancel revokes nothing, Revoke key revokes it", async () => {
            const user = userEvent.setup();
            listApiKeys.mockResolvedValueOnce([KEY]).mockResolvedValue([]);
            revokeApiKey.mockResolvedValue(true);
            render(<DeveloperSettingsSection teamId="t1" />);

            await user.click(await screen.findByRole("button", { name: "Revoke CI bot" }));
            let dialog = await screen.findByRole("alertdialog");
            expect(within(dialog).getByText("CI bot")).toBeInTheDocument();
            expect(dialog.textContent).not.toMatch(/team key/i);
            await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
            await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
            expect(revokeApiKey).not.toHaveBeenCalled();

            await user.click(screen.getByRole("button", { name: "Revoke CI bot" }));
            dialog = await screen.findByRole("alertdialog");
            await user.click(within(dialog).getByRole("button", { name: "Revoke key" }));
            await waitFor(() => expect(revokeApiKey).toHaveBeenCalledWith("tok", "k1"));
            await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
        });

        it("a team key's dialog says it is a team key", async () => {
            const user = userEvent.setup();
            listTeamApiKeys.mockResolvedValue([TEAM_KEY]);
            render(<DeveloperSettingsSection teamId="t1" />);
            await user.click(await screen.findByRole("button", { name: "Revoke Deploy bot" }));
            expect((await screen.findByRole("alertdialog")).textContent).toMatch(/team key/i);
            await user.click(screen.getByRole("button", { name: "Cancel" }));
            expect(revokeTeamApiKey).not.toHaveBeenCalled();
        });

        it("a webhook: Cancel deletes nothing, Delete webhook deletes it", async () => {
            const user = userEvent.setup();
            listWebhooks.mockResolvedValueOnce([HOOK]).mockResolvedValue([]);
            deleteWebhook.mockResolvedValue(true);
            render(<DeveloperSettingsSection teamId="t1" />);

            await user.click(
                await screen.findByRole("button", { name: "Delete https://x.example/hook" })
            );
            let dialog = await screen.findByRole("alertdialog");
            expect(within(dialog).getByText("Delete this webhook?")).toBeInTheDocument();
            expect(within(dialog).getByText("https://x.example/hook")).toBeInTheDocument();
            await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
            await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
            expect(deleteWebhook).not.toHaveBeenCalled();

            await user.click(
                screen.getByRole("button", { name: "Delete https://x.example/hook" })
            );
            dialog = await screen.findByRole("alertdialog");
            await user.click(within(dialog).getByRole("button", { name: "Delete webhook" }));
            await waitFor(() => expect(deleteWebhook).toHaveBeenCalledWith("tok", "w1"));
        });

        it("a refused revoke stays open and says so", async () => {
            const user = userEvent.setup();
            listApiKeys.mockResolvedValue([KEY]);
            revokeApiKey.mockResolvedValue(false);
            render(<DeveloperSettingsSection teamId="t1" />);
            await user.click(await screen.findByRole("button", { name: "Revoke CI bot" }));
            const dialog = await screen.findByRole("alertdialog");
            await user.click(within(dialog).getByRole("button", { name: "Revoke key" }));
            expect(await within(dialog).findByText(/Something went wrong/i)).toBeInTheDocument();
        });
    });

    // The log's own behaviour is in SecurityLogSection.test; this is that
    // the owner finds it here, for the team the panel is about.
    it("shows the owner the team's security log", async () => {
        listTeamSecurityEvents.mockResolvedValue({ events: [], nextBefore: null });
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(await screen.findByText("Security log")).toBeInTheDocument();
        expect(listTeamSecurityEvents).toHaveBeenCalledWith("tok", "t1");
    });

    /**
     * A non-owner gets a 404 (`null`), and the section is ABSENT, not
     * empty — "no team keys" would be a false statement about the team.
     */
    it("hides the team-keys section from anyone but the owner", async () => {
        render(<DeveloperSettingsSection teamId="t1" />);
        await waitFor(() => expect(listTeamApiKeys).toHaveBeenCalled());
        expect(await screen.findByText(/No API keys yet/i)).toBeInTheDocument();
        expect(screen.queryByText("Team API keys")).not.toBeInTheDocument();
        expect(screen.queryByText(/No team keys right now/i)).not.toBeInTheDocument();
    });

    // A key Genos paused after unusual activity (MIP-2259).
    it("labels a paused key and re-enables it", async () => {
        listApiKeys
            .mockResolvedValueOnce([{ ...KEY, suspendedAt: "2026-11-29T00:00:00Z" }])
            .mockResolvedValue([KEY]);
        resumeApiKey.mockResolvedValue({ status: "resumed" });
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(await screen.findByText("Paused")).toBeInTheDocument();

        await userEvent.setup().click(screen.getByRole("button", { name: "Re-enable CI bot" }));
        await waitFor(() => expect(resumeApiKey).toHaveBeenCalledWith("tok", "k1", undefined));
        await waitFor(() => expect(screen.queryByText("Paused")).not.toBeInTheDocument());
    });

    it("keeps a key paused and says so when re-enabling fails", async () => {
        listApiKeys.mockResolvedValue([{ ...KEY, suspendedAt: "2026-11-29T00:00:00Z" }]);
        resumeApiKey.mockResolvedValue({ status: "error" });
        render(<DeveloperSettingsSection teamId="t1" />);
        await userEvent
            .setup()
            .click(await screen.findByRole("button", { name: "Re-enable CI bot" }));
        expect(
            await screen.findByText("Couldn't re-enable that key. Try again.")
        ).toBeInTheDocument();
        expect(screen.getByText("Paused")).toBeInTheDocument();
    });

    // Re-enabling asks for the password again (MIP-2697).
    it("asks for the password when the server refuses, then re-enables", async () => {
        listApiKeys
            .mockResolvedValueOnce([{ ...KEY, suspendedAt: "2026-11-29T00:00:00Z" }])
            .mockResolvedValue([KEY]);
        resumeApiKey
            .mockResolvedValueOnce({ status: "recent_auth" })
            .mockResolvedValue({ status: "resumed" });
        confirmPassword.mockResolvedValue({ status: "ok", token: "pw-token" });
        render(<DeveloperSettingsSection teamId="t1" />);
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: "Re-enable CI bot" }));

        const dialog = await screen.findByRole("dialog");
        await user.type(within(dialog).getByLabelText("Your password"), "secret-pass");
        await user.click(within(dialog).getByRole("button", { name: "Continue" }));

        await waitFor(() =>
            expect(resumeApiKey).toHaveBeenLastCalledWith("tok", "k1", "pw-token")
        );
        await waitFor(() => expect(screen.queryByText("Paused")).not.toBeInTheDocument());
    });

    it("stays paused without an error when the password prompt is cancelled", async () => {
        listApiKeys.mockResolvedValue([{ ...KEY, suspendedAt: "2026-11-29T00:00:00Z" }]);
        resumeApiKey.mockResolvedValue({ status: "recent_auth" });
        render(<DeveloperSettingsSection teamId="t1" />);
        const user = userEvent.setup();
        await user.click(await screen.findByRole("button", { name: "Re-enable CI bot" }));
        const dialog = await screen.findByRole("dialog");
        await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(resumeApiKey).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Couldn't re-enable that key. Try again.")).toBeNull();
        expect(screen.getByText("Paused")).toBeInTheDocument();
    });

    // The team list labels it too; only the key's owner can re-enable it.
    it("labels a paused team key without offering Re-enable there", async () => {
        listTeamApiKeys.mockResolvedValue([{ ...TEAM_KEY, suspendedAt: "2026-11-29T00:00:00Z" }]);
        render(<DeveloperSettingsSection teamId="t1" />);
        expect(await screen.findByText("Paused")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Re-enable/ })).not.toBeInTheDocument();
    });
});

describe("renaming an API key (MIP-4243)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        listApiKeys.mockResolvedValue([KEY]);
        listWebhooks.mockResolvedValue([]);
        listTeamApiKeys.mockResolvedValue(null);
    });

    const open = async () => {
        render(<DeveloperSettingsSection teamId={null} />);
        await userEvent.click(await screen.findByRole("button", { name: "Rename CI bot" }));
        const field = screen.getByRole("textbox", { name: "Rename CI bot" });
        await userEvent.clear(field);
        return field;
    };

    it("saves the new name and shows it in the row", async () => {
        renameApiKey.mockResolvedValue(true);
        const field = await open();
        listApiKeys.mockResolvedValue([{ ...KEY, name: "Claude Code" }]);
        await userEvent.type(field, " Claude Code {Enter}");

        expect(renameApiKey).toHaveBeenCalledWith("tok", "k1", "Claude Code");
        expect(await screen.findByText("Claude Code")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Rename Claude Code" })).toHaveFocus();
    });

    it("keeps the field and says so when the server refuses", async () => {
        renameApiKey.mockResolvedValue(false);
        const field = await open();
        await userEvent.type(field, "Other{Enter}");

        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't rename the key");
        expect(field).toHaveValue("Other");
    });

    it("leaves the name alone on Escape and on an empty field", async () => {
        const field = await open();
        expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
        await userEvent.type(field, "x{Escape}");

        expect(screen.getByText("CI bot")).toBeInTheDocument();
        expect(renameApiKey).not.toHaveBeenCalled();
    });
});
