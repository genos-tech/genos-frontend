// MIP-2982: Settings > Security, passkeys. The server enforces the rules (the recent
// confirmation, the limit, the one-time challenge); these tests pin what the person sees and what
// the screen sends. The HTTP layer is faked at `authApi`, the browser's sheet at
// `startRegistration`, so the service's mapping of the server's codes is covered too.
import { CssVarsProvider } from "@mui/joy/styles";
import { render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { __resetToasts } from "../components/ui/feedback/toastStore";
import { ModalFrame } from "../components/ui/modal/ModalFrame";
import { PasskeySection } from "../features/security/PasskeySection";
import { formatPasskeyWhen } from "../features/security/passkeyWhen";
import { forgetRecentAuth } from "../services/recentAuth";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
const del = vi.fn();
vi.mock("../services/api", () => ({
    authApi: () => ({ get, post, patch, delete: del }),
    nonAuthApi: () => ({ get, post }),
}));

const startRegistration = vi.fn();
const startAuthentication = vi.fn();
vi.mock("@simplewebauthn/browser", () => ({
    startRegistration: (...a: unknown[]) => startRegistration(...a),
    startAuthentication: (...a: unknown[]) => startAuthentication(...a),
    WebAuthnAbortService: { cancelCeremony: () => {} },
}));

const toasts = vi.fn();
vi.mock("../components/ui/feedback/toastStore", async () => {
    const actual = await vi.importActual<typeof import("../components/ui/feedback/toastStore")>(
        "../components/ui/feedback/toastStore"
    );
    return { ...actual, toast: { ...actual.toast, success: (m: string) => toasts(m) } };
});

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";

const refused = (status: number, code?: string) =>
    new AxiosError("refused", undefined, undefined, undefined, {
        status,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: code ? { code } : {},
    });

const PHONE = {
    id: "p1",
    label: "iPhone · Safari",
    created_at: "2026-12-01T01:00:00Z",
    last_used_at: "2026-12-02T01:00:00Z",
    synced: true,
    suspended: false,
};
const LAPTOP = {
    id: "p2",
    label: "Mac · Chrome",
    created_at: "2026-12-03T01:00:00Z",
    last_used_at: null,
    synced: false,
    suspended: true,
};
const NEW = { ...PHONE, id: "p3", label: "Linux · Chrome", last_used_at: null, synced: false };

const render = () =>
    rtlRender(
        <CssVarsProvider>
            <PasskeySection />
        </CssVarsProvider>
    );

const addButton = () => screen.findByRole("button", { name: "Add a passkey" });
const rows = () => screen.queryAllByTestId("passkey-row");

const options = { data: { challenge_id: "c1", publicKey: { challenge: "x" } } };

beforeEach(() => {
    vi.clearAllMocks();
    __resetToasts();
    forgetRecentAuth();
    // jsdom has none: this is how a page knows the browser has passkeys.
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    get.mockResolvedValue({ data: [] });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("what the section shows", () => {
    it("is not there at all when the server has passkeys switched off", async () => {
        get.mockRejectedValue(refused(404));
        const { container } = render();
        await waitFor(() => expect(get).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 0));
        expect(container.querySelector("[data-testid='passkey-section']")).toBeNull();
        expect(screen.queryByText("Passkeys")).not.toBeInTheDocument();
    });

    it("offers a retry when the list cannot be loaded", async () => {
        get.mockRejectedValueOnce(refused(500)).mockResolvedValue({ data: [PHONE] });
        render();
        await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
        expect(await screen.findByText("iPhone · Safari")).toBeInTheDocument();
    });

    it("shows the description and the add button when there are none", async () => {
        render();
        expect(await addButton()).toBeInTheDocument();
        expect(screen.getByText(/can't be phished/)).toBeInTheDocument();
        expect(rows()).toHaveLength(0);
        expect(get).toHaveBeenCalledWith("/user/passkeys/", expect.anything());
    });

    it("lists name, dates, the synced badge and the paused line", async () => {
        get.mockResolvedValue({ data: [PHONE, LAPTOP] });
        render();
        await addButton();
        const [phone, laptop] = rows();
        expect(within(phone).getByText("Synced")).toBeInTheDocument();
        expect(within(phone).getByText(/Added Dec 1, 2026 · Last used/)).toBeInTheDocument();
        expect(within(phone).queryByText(/Paused/)).not.toBeInTheDocument();
        expect(within(laptop).queryByText("Synced")).not.toBeInTheDocument();
        expect(within(laptop).getByText(/Never used/)).toBeInTheDocument();
        expect(
            within(laptop).getByText(
                "Paused: this passkey looked copied. Remove it and add it again."
            )
        ).toBeInTheDocument();
    });

    it("offers only Remove on a paused passkey", async () => {
        get.mockResolvedValue({ data: [LAPTOP] });
        render();
        await userEvent.click(
            await screen.findByRole("button", { name: "Actions for Mac · Chrome" })
        );
        expect(screen.getByRole("menuitem", { name: "Remove" })).toBeInTheDocument();
        expect(screen.queryByRole("menuitem", { name: "Rename" })).not.toBeInTheDocument();
    });

    it("keeps the list but no add button in a browser that cannot make passkeys", async () => {
        vi.stubGlobal("PublicKeyCredential", undefined);
        get.mockResolvedValue({ data: [PHONE] });
        render();
        expect(
            await screen.findByText(
                "This browser can't create passkeys. Try Safari, Chrome or Edge."
            )
        ).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add a passkey" })).not.toBeInTheDocument();
        expect(rows()).toHaveLength(1);
    });

    it("adds one in a Mac app that has the sheet of macOS (MIP-4077)", async () => {
        vi.stubGlobal("genosDesktop", { passkeys: true });
        vi.stubGlobal("navigator", { userAgent: MAC });
        post.mockResolvedValueOnce(options);
        startRegistration.mockRejectedValue(
            Object.assign(new Error("x"), { name: "NotAllowedError" })
        );
        render();
        await userEvent.click(await addButton());
        // Refused at once: no sheet was there to be closed.
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(startRegistration).toHaveBeenCalledTimes(1);
    });

    it("sends a person in the Mac app to the browser for a new one (MIP-4077)", async () => {
        vi.stubGlobal("genosDesktop", {});
        vi.stubGlobal("navigator", { userAgent: MAC });
        get.mockResolvedValue({ data: [PHONE] });
        render();
        expect(
            await screen.findByText("The Mac app can't create passkeys. Add one in your browser.")
        ).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add a passkey" })).not.toBeInTheDocument();
        expect(rows()).toHaveLength(1);
    });
});

describe("adding a passkey", () => {
    it("asks for the password, opens the sheet, shows the row and offers to name it", async () => {
        post.mockImplementation((url: string, body: { recent_auth_token?: string }) => {
            if (url === "/user/confirm-password/") {
                return Promise.resolve({ data: { recent_auth_token: "ra", expires_in: 600 } });
            }
            if (url === "/user/passkeys/register/options/") {
                return body.recent_auth_token
                    ? Promise.resolve(options)
                    : Promise.reject(refused(403, "recent_auth_required"));
            }
            return Promise.resolve({ data: NEW });
        });
        startRegistration.mockResolvedValue({ id: "cred" });
        render();
        await userEvent.click(await addButton());

        const confirm = await screen.findByRole("dialog", { name: "Confirm it's you" });
        expect(within(confirm).getByText(/adding or removing a passkey/)).toBeInTheDocument();
        await userEvent.type(within(confirm).getByLabelText("Your password"), "pw");
        await userEvent.click(within(confirm).getByRole("button", { name: "Continue" }));

        const rename = await screen.findByRole("dialog", { name: "Rename passkey" });
        expect(within(rename).getByLabelText("Name")).toHaveValue("Linux · Chrome");
        expect(startRegistration).toHaveBeenCalledWith({ optionsJSON: { challenge: "x" } });
        expect(post).toHaveBeenCalledWith(
            "/user/passkeys/register/verify/",
            { challenge_id: "c1", credential: { id: "cred" } },
            expect.anything()
        );
        expect(toasts).toHaveBeenCalledWith("Passkey added");
        expect(rows()).toHaveLength(1);
    });

    it("does nothing more when the password question is cancelled", async () => {
        post.mockRejectedValue(refused(403, "recent_auth_required"));
        render();
        await userEvent.click(await addButton());
        const confirm = await screen.findByRole("dialog", { name: "Confirm it's you" });
        await userEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
        expect(startRegistration).not.toHaveBeenCalled();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("says nothing when the browser's sheet is cancelled", async () => {
        post.mockResolvedValue(options);
        startRegistration.mockRejectedValue(
            Object.assign(new Error("x"), { name: "NotAllowedError" })
        );
        render();
        await userEvent.click(await addButton());
        await waitFor(() => expect(startRegistration).toHaveBeenCalled());
        await waitFor(async () => expect(await addButton()).toBeEnabled());
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(post).toHaveBeenCalledTimes(1);
        expect(toasts).not.toHaveBeenCalled();
    });

    it.each([
        ["InvalidStateError", "This device already has a passkey for your account."],
        ["UnknownError", "Something went wrong. Nothing was changed."],
    ])("explains a %s from the browser", async (name, text) => {
        post.mockResolvedValue(options);
        startRegistration.mockRejectedValue(Object.assign(new Error("x"), { name }));
        render();
        await userEvent.click(await addButton());
        expect(await screen.findByRole("alert")).toHaveTextContent(text);
    });

    it.each([
        [409, "passkey_limit_reached", "You have 20 passkeys, the most allowed."],
        [403, "recent_signin_required", "sign out and sign in again"],
        [503, "passkey_unavailable", "Something went wrong."],
        [429, undefined, "Too many attempts."],
    ])("maps the server's %s %s to a line", async (status, code, text) => {
        post.mockRejectedValue(refused(status, code));
        render();
        await userEvent.click(await addButton());
        expect(await screen.findByRole("alert")).toHaveTextContent(text);
        expect(startRegistration).not.toHaveBeenCalled();
    });

    it("says so when the saved passkey is refused", async () => {
        post.mockImplementation((url: string) =>
            url.endsWith("options/")
                ? Promise.resolve(options)
                : Promise.reject(refused(400, "passkey_challenge_invalid"))
        );
        startRegistration.mockResolvedValue({ id: "cred" });
        render();
        await userEvent.click(await addButton());
        expect(await screen.findByRole("alert")).toHaveTextContent("The setup expired.");
        expect(rows()).toHaveLength(0);
    });
});

describe("renaming and removing", () => {
    const openMenu = async (item: "Rename" | "Remove") => {
        await userEvent.click(
            await screen.findByRole("button", { name: "Actions for iPhone · Safari" })
        );
        await userEvent.click(screen.getByRole("menuitem", { name: item }));
    };

    // Settings is a dialog: Escape on the row menu must close the menu, not Settings.
    it("keeps the dialog behind open when Escape closes the row menu", async () => {
        get.mockResolvedValue({ data: [PHONE] });
        const onClose = vi.fn();
        rtlRender(
            <CssVarsProvider>
                <ModalFrame title="Settings" open onClose={onClose}>
                    <PasskeySection />
                </ModalFrame>
            </CssVarsProvider>
        );
        await userEvent.click(
            await screen.findByRole("button", { name: "Actions for iPhone · Safari" })
        );
        expect(screen.getByRole("menu")).toBeInTheDocument();
        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
        expect(onClose).not.toHaveBeenCalled();
    });

    it("saves a new name and reloads the list", async () => {
        get.mockResolvedValueOnce({ data: [PHONE] }).mockResolvedValue({
            data: [{ ...PHONE, label: "Work phone" }],
        });
        patch.mockResolvedValue({ data: { ...PHONE, label: "Work phone" } });
        render();
        await openMenu("Rename");
        const field = screen.getByLabelText("Name");
        await userEvent.clear(field);
        await userEvent.type(field, "  Work phone {Enter}");
        expect(await screen.findByText("Work phone")).toBeInTheDocument();
        expect(patch).toHaveBeenCalledWith(
            "/user/passkeys/p1/",
            { label: "Work phone" },
            expect.anything()
        );
    });

    it("keeps the dialog open with the reason when the name is refused", async () => {
        get.mockResolvedValue({ data: [PHONE] });
        patch.mockRejectedValue(refused(400, "invalid_label"));
        render();
        await openMenu("Rename");
        await userEvent.type(screen.getByLabelText("Name"), "x{Enter}");
        const dialog = screen.getByRole("dialog", { name: "Rename passkey" });
        expect(await within(dialog).findByRole("alert")).toHaveTextContent("1 to 64 characters");
    });

    it("asks first, then removes the row", async () => {
        get.mockResolvedValueOnce({ data: [PHONE] }).mockResolvedValue({ data: [] });
        del.mockResolvedValue({});
        render();
        await openMenu("Remove");
        const ask = screen.getByRole("alertdialog", { name: "Remove this passkey?" });
        expect(within(ask).getByText(/Also delete it from the device/)).toBeInTheDocument();
        expect(del).not.toHaveBeenCalled();
        await userEvent.click(within(ask).getByRole("button", { name: "Remove" }));
        await waitFor(() => expect(rows()).toHaveLength(0));
        expect(del).toHaveBeenCalledWith(
            "/user/passkeys/p1/",
            expect.objectContaining({ data: { recent_auth_token: undefined } })
        );
        expect(toasts).toHaveBeenCalledWith("Passkey removed");
        expect(await addButton()).toHaveFocus();
    });

    it.each([
        ["an account with a password", true],
        ["a Google or GitHub account", false],
    ])("says what stays signed in for %s", async (_, eligible) => {
        get.mockImplementation((url: string) =>
            Promise.resolve({ data: url === "/user/mfa/" ? { eligible } : [PHONE] })
        );
        render();
        await addButton();
        await waitFor(() => expect(get).toHaveBeenCalledWith("/user/mfa/", expect.anything()));
        await openMenu("Remove");
        const ask = screen.getByRole("alertdialog", { name: "Remove this passkey?" });
        expect(
            within(ask).getByText(/Devices that are already signed in stay signed in\./)
        ).toBeInTheDocument();
        await waitFor(() =>
            expect(within(ask).queryAllByText(/reset your password/)).toHaveLength(
                eligible ? 1 : 0
            )
        );
    });

    it("asks for the password when the server wants it, then removes", async () => {
        get.mockResolvedValueOnce({ data: [PHONE] }).mockResolvedValue({ data: [] });
        del.mockRejectedValueOnce(refused(403, "recent_auth_required")).mockResolvedValue({});
        post.mockResolvedValue({ data: { recent_auth_token: "ra", expires_in: 600 } });
        render();
        await openMenu("Remove");
        await userEvent.click(
            within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" })
        );
        const confirm = await screen.findByRole("dialog", { name: "Confirm it's you" });
        await userEvent.type(within(confirm).getByLabelText("Your password"), "pw{Enter}");
        await waitFor(() => expect(rows()).toHaveLength(0));
        expect(del).toHaveBeenLastCalledWith(
            "/user/passkeys/p1/",
            expect.objectContaining({ data: { recent_auth_token: "ra" } })
        );
    });

    it("keeps the row and says why when removing fails", async () => {
        get.mockResolvedValue({ data: [PHONE] });
        del.mockRejectedValue(refused(500));
        render();
        await openMenu("Remove");
        await userEvent.click(
            within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" })
        );
        expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
        expect(rows()).toHaveLength(1);
        expect(toasts).not.toHaveBeenCalled();
    });
});

describe("telling the password manager about a removal", () => {
    const ACCEPTED = {
        rpId: "genos.example",
        userId: "aGFuZGxl",
        allAcceptedCredentialIds: ["a2V5"],
    };
    const signal = vi.fn();
    const browserWith = (calls: object) => Object.assign(function PublicKeyCredential() {}, calls);

    beforeEach(() => {
        get.mockResolvedValueOnce({ data: [PHONE] }).mockResolvedValue({ data: [] });
        signal.mockResolvedValue(undefined);
        vi.stubGlobal(
            "PublicKeyCredential",
            browserWith({ signalAllAcceptedCredentials: signal })
        );
    });
    afterEach(() => vi.unstubAllGlobals());

    const remove = async () => {
        render();
        await userEvent.click(
            await screen.findByRole("button", { name: "Actions for iPhone · Safari" })
        );
        await userEvent.click(await screen.findByRole("menuitem", { name: "Remove" }));
        const dialog = await screen.findByRole("alertdialog");
        await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    };
    const done = () => waitFor(() => expect(toasts).toHaveBeenCalledWith("Passkey removed"));

    it("passes on what the server answered", async () => {
        del.mockResolvedValue({ data: { accepted: ACCEPTED } });
        await remove();
        await done();
        expect(signal).toHaveBeenCalledTimes(1);
        expect(signal).toHaveBeenCalledWith(ACCEPTED);
    });

    it("sends the empty list after the last passkey", async () => {
        const none = { ...ACCEPTED, allAcceptedCredentialIds: [] };
        del.mockResolvedValue({ data: { accepted: none } });
        await remove();
        await done();
        expect(signal).toHaveBeenCalledWith(none);
    });

    it("says nothing to it when the server sends no list", async () => {
        del.mockResolvedValue({ data: "" });
        await remove();
        await done();
        expect(signal).not.toHaveBeenCalled();
    });

    it("says nothing to it when the removal failed", async () => {
        del.mockRejectedValue(refused(500));
        await remove();
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(signal).not.toHaveBeenCalled();
    });

    it.each([
        ["a browser without the call", {}],
        ["a browser without passkeys", undefined],
        [
            "a call that throws",
            {
                signalAllAcceptedCredentials: () => {
                    throw new TypeError("bad");
                },
            },
        ],
        [
            "a call that rejects",
            { signalAllAcceptedCredentials: () => Promise.reject(new Error("SecurityError")) },
        ],
        [
            "a call that never answers",
            { signalAllAcceptedCredentials: () => new Promise(() => {}) },
        ],
    ])("removes as usual in %s", async (_, credentials) => {
        vi.stubGlobal("PublicKeyCredential", credentials && browserWith(credentials));
        del.mockResolvedValue({ data: { accepted: ACCEPTED } });
        await remove();
        await done();
        await waitFor(() => expect(rows()).toHaveLength(0));
        // Without passkeys the section says so, in a neutral note; nothing else is said.
        expect(screen.queryAllByRole("alert")).toHaveLength(credentials ? 0 : 1);
    });
});

describe("an account with no password that has a passkey", () => {
    const reauth = async (url: string) =>
        url === "/user/passkeys/reauth/options/"
            ? { data: { challenge_id: "r1", publicKey: { challenge: "x" } } }
            : { data: { recent_auth_token: "ra", expires_in: 600 } };
    /** The server's answer until the call carries the token a passkey gave. */
    const gated = (body: { recent_auth_token?: string }, data: unknown) =>
        body.recent_auth_token
            ? Promise.resolve({ data })
            : Promise.reject(refused(403, "recent_passkey_required"));

    beforeEach(() => {
        vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
        startAuthentication.mockResolvedValue({ id: "cred" });
        get.mockResolvedValue({ data: [PHONE] });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const remove = async () => {
        await userEvent.click(
            await screen.findByRole("button", { name: "Actions for iPhone · Safari" })
        );
        await userEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
        const ask = screen.getByRole("alertdialog", { name: "Remove this passkey?" });
        await userEvent.click(within(ask).getByRole("button", { name: "Remove" }));
    };
    const usePasskey = async () => {
        const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
        expect(within(dialog).queryByLabelText("Your password")).toBeNull();
        await userEvent.click(within(dialog).getByRole("button", { name: "Use a passkey" }));
    };

    it("confirms with it, then removes", async () => {
        post.mockImplementation(reauth);
        del.mockImplementation((_url: string, config: { data: { recent_auth_token?: string } }) =>
            gated(config.data, {})
        );
        render();
        await remove();
        await usePasskey();

        await waitFor(() => expect(toasts).toHaveBeenCalledWith("Passkey removed"));
        expect(del).toHaveBeenLastCalledWith(
            "/user/passkeys/p1/",
            expect.objectContaining({ data: { recent_auth_token: "ra" } })
        );
        expect(screen.queryByText(/sign out and sign in again/)).toBeNull();
    });

    it("confirms with it, then adds", async () => {
        post.mockImplementation((url: string, body: { recent_auth_token?: string }) => {
            if (url === "/user/passkeys/register/options/") {
                return gated(body, { challenge_id: "c1", publicKey: { challenge: "x" } });
            }
            if (url === "/user/passkeys/register/verify/") return Promise.resolve({ data: NEW });
            return reauth(url);
        });
        startRegistration.mockResolvedValue({ id: "new" });
        render();
        await userEvent.click(await addButton());
        await usePasskey();

        await waitFor(() => expect(toasts).toHaveBeenCalledWith("Passkey added"));
    });

    it("keeps the passkey and says nothing when the question is closed", async () => {
        post.mockImplementation(reauth);
        del.mockRejectedValue(refused(403, "recent_passkey_required"));
        render();
        await remove();
        const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(screen.queryByRole("alert")).toBeNull();
        expect(del).toHaveBeenCalledTimes(1);
        expect(rows()).toHaveLength(1);
    });
});

describe("formatPasskeyWhen", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    it("is relative inside a week and a date after", () => {
        expect(formatPasskeyWhen("2026-12-07T10:00:00Z", "en", now)).toBe("2 hours ago");
        expect(formatPasskeyWhen("2026-12-06T10:00:00Z", "en", now)).toBe("yesterday");
        expect(formatPasskeyWhen("2026-11-03T10:00:00Z", "en", now)).toBe("Nov 3, 2026");
        expect(formatPasskeyWhen("nonsense", "en", now)).toBe("");
    });
});

// MIP-3018: a password reset pauses a recently added passkey until its owner confirms it with the
// new password.
describe("a passkey paused by a password reset", () => {
    const PAUSED = { ...LAPTOP, suspended_reason: "reset_review" };
    const USABLE = { ...PAUSED, suspended: false, suspended_reason: null };

    const serverAsksForThePassword = () =>
        post.mockImplementation((url: string, body: { recent_auth_token?: string }) => {
            if (url === "/user/confirm-password/") {
                return Promise.resolve({ data: { recent_auth_token: "ra", expires_in: 600 } });
            }
            if (url === "/user/passkeys/p2/confirm/") {
                return body.recent_auth_token
                    ? Promise.resolve({ data: USABLE })
                    : Promise.reject(refused(403, "recent_auth_required"));
            }
            // "Use a passkey" would be offered if this were asked for.
            return Promise.resolve(options);
        });

    const confirmButton = () => screen.findByRole("button", { name: "Confirm" });

    it("says why and offers Confirm, which a copied passkey does not", async () => {
        get.mockResolvedValue({
            data: [PAUSED, { ...LAPTOP, id: "p4", suspended_reason: "counter" }],
        });
        render();
        await addButton();
        const [reset, copied] = rows();
        expect(within(reset).getByText(/Paused after your password reset/)).toBeInTheDocument();
        expect(within(reset).getByRole("button", { name: "Confirm" })).toHaveAccessibleDescription(
            "Mac · Chrome"
        );
        expect(within(copied).getByText(/looked copied/)).toBeInTheDocument();
        expect(within(copied).queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    });

    it("asks for the password only, then shows it as usable", async () => {
        get.mockResolvedValueOnce({ data: [PAUSED] }).mockResolvedValue({ data: [USABLE] });
        serverAsksForThePassword();
        render();
        await userEvent.click(await confirmButton());

        const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
        expect(within(dialog).getByText(/enter your new password/)).toBeInTheDocument();
        expect(
            within(dialog).queryByRole("button", { name: "Use a passkey" })
        ).not.toBeInTheDocument();
        expect(post).not.toHaveBeenCalledWith(
            "/user/passkeys/reauth/options/",
            expect.anything(),
            expect.anything()
        );
        await userEvent.type(within(dialog).getByLabelText("Your password"), "new pw");
        await userEvent.click(within(dialog).getByRole("button", { name: "Continue" }));

        await waitFor(() => expect(toasts).toHaveBeenCalledWith("Passkey confirmed"));
        await waitFor(() => expect(screen.queryByText(/Paused/)).not.toBeInTheDocument());
        expect(post).toHaveBeenCalledWith(
            "/user/passkeys/p2/confirm/",
            { recent_auth_token: "ra" },
            expect.anything()
        );
    });

    it("stays paused when the question is cancelled", async () => {
        get.mockResolvedValue({ data: [PAUSED] });
        serverAsksForThePassword();
        render();
        await userEvent.click(await confirmButton());
        const dialog = await screen.findByRole("dialog", { name: "Confirm it's you" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(screen.getByText(/Paused after your password reset/)).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(toasts).not.toHaveBeenCalled();
    });

    it("says something went wrong when the server will not", async () => {
        get.mockResolvedValue({ data: [PAUSED] });
        post.mockRejectedValue(refused(409, "passkey_not_confirmable"));
        render();
        await userEvent.click(await confirmButton());
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(toasts).not.toHaveBeenCalled();
    });
});
