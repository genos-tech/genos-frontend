/**
 * MIP-2294: the Turnstile human check on the sign-up, sign-in and password-reset forms. Off
 * unless the build has a site key; on, the widget sits above the submit button and its one-use
 * token goes with the request. Cloudflare's script is never loaded here: a fake
 * `window.turnstile` stands in.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SignInForm } from "../features/admin/components/SignInForm";
import { SignUpForm } from "../features/admin/components/SignUpForm";
import { requestPasswordReset } from "../features/admin/services/passwordReset";
import { signIn } from "../features/admin/services/signin";
import { signUp } from "../features/admin/services/signup";
import { TURNSTILE_SCRIPT_URL } from "../features/admin/utils/turnstile";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ setAccessToken: vi.fn() }),
}));
vi.mock("../features/admin/services/signin", () => ({ signIn: vi.fn() }));
vi.mock("../features/admin/services/signup", () => ({ signUp: vi.fn() }));
vi.mock("../features/admin/services/passwordReset", () => ({ requestPasswordReset: vi.fn() }));

type Options = { sitekey: string; callback: (token: string) => void };
let widgets: Options[] = [];
const fake = {
    render: vi.fn((_: HTMLElement, options: Record<string, unknown>) => {
        widgets.push(options as unknown as Options);
        return `w${widgets.length}`;
    }),
    reset: vi.fn(),
    remove: vi.fn(),
};

const wrap = (ui: React.ReactElement) =>
    render(
        <CssVarsProvider>
            <MemoryRouter>{ui}</MemoryRouter>
        </CssVarsProvider>
    );

const s = en.admin.auth.signIn;
const fillSignIn = () => {
    fireEvent.change(screen.getByPlaceholderText(s.emailPlaceholder), {
        target: { value: "pat@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText(s.passwordPlaceholder), {
        target: { value: "pw-1" },
    });
};
const submitSignIn = () => fireEvent.click(screen.getByRole("button", { name: s.submit }));

beforeEach(() => {
    vi.clearAllMocks();
    widgets = [];
    window.turnstile = fake;
    localStorage.clear();
});

afterEach(() => {
    vi.unstubAllEnvs();
    delete window.turnstile;
});

describe("switched off (no site key)", () => {
    it("draws nothing, loads nothing, and signs in as before", async () => {
        vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "");
        wrap(<SignInForm />);
        fillSignIn();
        submitSignIn();
        // The same call as before the check existed: no await, no token.
        expect(signIn).toHaveBeenCalledWith(
            "pat@example.com",
            "pw-1",
            expect.any(Function),
            undefined
        );
        expect(screen.queryByTestId("turnstile-check")).toBeNull();
        expect(fake.render).not.toHaveBeenCalled();
        expect(document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`)).toBeNull();
    });
});

describe("switched on", () => {
    beforeEach(() => vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "site-key"));

    it("puts the widget just above the sign-in button and sends its token once", async () => {
        wrap(<SignInForm />);
        await waitFor(() => expect(widgets).toHaveLength(1));
        expect(widgets[0].sitekey).toBe("site-key");
        const box = screen.getByTestId("turnstile-check");
        expect(box.nextElementSibling).toBe(screen.getByRole("button", { name: s.submit }));

        widgets[0].callback("tok-1");
        fillSignIn();
        submitSignIn();
        await waitFor(() =>
            expect(signIn).toHaveBeenCalledWith(
                "pat@example.com",
                "pw-1",
                expect.any(Function),
                "tok-1"
            )
        );
        // The token is spent: a new one is asked for.
        await waitFor(() => expect(fake.reset).toHaveBeenCalledWith("w1"));
    });

    it("a submit before the token arrives waits for it", async () => {
        wrap(<SignInForm />);
        await waitFor(() => expect(widgets).toHaveLength(1));
        fillSignIn();
        submitSignIn();
        expect(signIn).not.toHaveBeenCalled();
        widgets[0].callback("late");
        await waitFor(() =>
            expect(signIn).toHaveBeenCalledWith(
                "pat@example.com",
                "pw-1",
                expect.any(Function),
                "late"
            )
        );
    });

    it("sends it with the password-reset request", async () => {
        vi.mocked(requestPasswordReset).mockResolvedValue(true);
        wrap(<SignInForm />);
        fireEvent.click(screen.getByRole("button", { name: s.forgotPassword }));
        await waitFor(() => expect(widgets).toHaveLength(2));
        widgets[1].callback("tok-reset");
        const dialog = within(screen.getByRole("dialog"));
        const email = dialog.getByPlaceholderText(en.admin.auth.forgotPassword.emailPlaceholder);
        fireEvent.change(email, { target: { value: "pat@example.com" } });
        fireEvent.click(screen.getByRole("button", { name: en.admin.auth.forgotPassword.submit }));
        await waitFor(() =>
            expect(requestPasswordReset).toHaveBeenCalledWith(
                "pat@example.com",
                expect.any(Function),
                "tok-reset"
            )
        );
    });

    it("sends it with a sign-up", async () => {
        const u = en.admin.auth.signUp;
        wrap(<SignUpForm />);
        await waitFor(() => expect(widgets).toHaveLength(1));
        widgets[0].callback("tok-up");
        const fill = (placeholder: string, value: string) =>
            fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
        fill(u.namePlaceholder, "Pat");
        fill(u.emailPlaceholder, "pat@example.com");
        fill(u.passwordPlaceholder, "Str0ngPassw0rd");
        fill(u.confirmPasswordPlaceholder, "Str0ngPassw0rd");
        fireEvent.click(screen.getByRole("checkbox", { name: /I agree to the/i }));
        fireEvent.click(screen.getByRole("button", { name: u.submit }));
        await waitFor(() => expect(signUp).toHaveBeenCalled());
        expect(vi.mocked(signUp).mock.calls[0][6]).toBe("tok-up");
    });
});
