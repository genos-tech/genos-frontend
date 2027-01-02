/**
 * MIP-4355: the sign-up email's link. In the browser that signed up the server answers with a
 * session and the person goes straight in; anywhere else the page says the address is confirmed,
 * as before. A server without the new route is asked the old way.
 */
import { StrictMode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { VerifyEmailHandler } from "../features/admin/components/VerifyEmailHandler";
import { enFull as en } from "../i18n/locales/en/full";

const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
    ...(await importOriginal<typeof import("react-router-dom")>()),
    useNavigate: () => navigate,
}));
const setAccessToken = vi.fn();
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: null, setAccessToken }),
    clearUserScopedLocalStorage: vi.fn(),
}));
vi.mock("../db/utils", () => ({ DatabaseUtils: { clearTeamScopedStores: vi.fn() } }));
vi.mock("../services/privateProfileStore", () => ({
    noteAccountMark: vi.fn(),
    privateProfileFromWire: vi.fn(() => ({})),
    setPrivateProfile: vi.fn(),
}));
const post = vi.fn();
const get = vi.fn();
vi.mock("../services/api", () => ({ nonAuthApi: () => ({ post, get }) }));

const copy = en.admin.auth.emailVerification;
const refused = (status: number) =>
    Object.assign(new Error("refused"), { isAxiosError: true, response: { status, data: {} } });

let token = 0;
const open = () => {
    token += 1;
    return render(
        <StrictMode>
            <CssVarsProvider>
                <MemoryRouter initialEntries={[`/verify-email?token=t${token}`]}>
                    <VerifyEmailHandler />
                </MemoryRouter>
            </CssVarsProvider>
        </StrictMode>
    );
};

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
});

describe("the link in the sign-up email", () => {
    it("signs in the browser that signed up and goes on, with one request", async () => {
        post.mockResolvedValue({
            data: { message: "verified", access: "a1", user_id: "u1", username: "Ana" },
        });
        open();

        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/jointeam", { replace: true }));
        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith("/user/verify-email/signin/", { token: `t${token}` });
        expect(setAccessToken).toHaveBeenCalledWith("a1");
        expect(localStorage.getItem("userId")).toBe("u1");
        expect(navigate).toHaveBeenCalledTimes(1);
    });

    it("only confirms the address when the server gives no session", async () => {
        post.mockResolvedValue({ data: { message: "verified" } });
        open();

        const button = await screen.findByRole("button", { name: copy.signInButton });
        expect(setAccessToken).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
        fireEvent.click(button);
        expect(navigate).toHaveBeenCalledWith("/signin");
    });

    it("asks the old way when the server has no such route", async () => {
        post.mockRejectedValue(refused(404));
        get.mockResolvedValue({ data: { message: "verified" } });
        open();

        await screen.findByRole("button", { name: copy.signInButton });
        expect(get).toHaveBeenCalledWith("/user/verify-email/", {
            params: { token: `t${token}` },
        });
    });

    it("says a used or old link is no longer good", async () => {
        post.mockRejectedValue(refused(400));
        open();

        await screen.findByRole("heading", { name: copy.invalidTitle });
        expect(get).not.toHaveBeenCalled();
        expect(setAccessToken).not.toHaveBeenCalled();
    });
});
