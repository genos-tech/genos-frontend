// MIP-3538: Settings > Security, the signed-in phones. The server decides whose phones they are and
// when to ask "Confirm it's you"; these tests pin what the person sees and what the screen sends.
// The HTTP layer is faked at `authApi`, so the service's reading of the answers is covered too.
import { CssVarsProvider } from "@mui/joy/styles";
import { render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { __resetToasts } from "../components/ui/feedback/toastStore";
import { SignedInPhonesSection } from "../features/security/SignedInPhonesSection";
import { forgetRecentAuth } from "../services/recentAuth";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

const get = vi.fn();
const post = vi.fn();
const del = vi.fn();
vi.mock("../services/api", () => ({
    authApi: () => ({ get, post, delete: del }),
    nonAuthApi: () => ({ get, post }),
}));

const toasts = vi.fn();
vi.mock("../components/ui/feedback/toastStore", async () => {
    const actual = await vi.importActual<typeof import("../components/ui/feedback/toastStore")>(
        "../components/ui/feedback/toastStore"
    );
    return { ...actual, toast: { ...actual.toast, success: (m: string) => toasts(m) } };
});

const refused = (status: number, code?: string) =>
    new AxiosError("refused", undefined, undefined, undefined, {
        status,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: code ? { code } : {},
    });

const URL = "/user/app-sessions/";
const NEW = {
    id: "s1",
    app: "phone",
    signed_in_at: "2026-12-20T01:00:00Z",
    last_used_at: "2026-12-24T01:00:00Z",
};
const OLD = { ...NEW, id: "s2", signed_in_at: "2026-11-02T01:00:00Z" };

const render = () =>
    rtlRender(
        <CssVarsProvider>
            <SignedInPhonesSection />
        </CssVarsProvider>
    );
const rows = () => screen.queryAllByTestId("signed-in-phone");
const shown = async (...phones: unknown[]) => {
    get.mockResolvedValue({ data: phones });
    render();
    await screen.findByText("Signed-in phones");
};
const dialog = () => screen.findByRole("alertdialog");
const press = async (where: HTMLElement, name: string) =>
    userEvent.click(within(where).getByRole("button", { name }));

beforeEach(() => {
    vi.resetAllMocks();
    __resetToasts();
    forgetRecentAuth();
    del.mockResolvedValue({ data: {} });
});

describe("what the section shows", () => {
    it("is not there at all while the server has it switched off", async () => {
        get.mockRejectedValue(refused(404));
        const { container } = render();
        await waitFor(() => expect(get).toHaveBeenCalledWith(URL, expect.anything()));
        await new Promise((r) => setTimeout(r, 0));
        expect(container.querySelector("[data-testid='signed-in-phones']")).toBeNull();
        expect(screen.queryByText(/phone/i)).not.toBeInTheDocument();
    });

    it("says so when no phone is signed in, and has nothing to press", async () => {
        await shown();
        expect(screen.getByText("No phone is signed in.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Sign out/ })).not.toBeInTheDocument();
    });

    it("names the app, when it signed in and when it was last used", async () => {
        await shown(NEW, OLD);
        expect(rows()).toHaveLength(2);
        expect(within(rows()[0]).getByText("iPhone app")).toBeInTheDocument();
        expect(rows()[0]).toHaveTextContent(/Signed in Dec 20, 2026, .+ · Last used/);
        expect(rows()[1]).toHaveTextContent(/Signed in Nov 2, 2026/);
    });

    it("offers all at once only when there is more than one", async () => {
        await shown(NEW);
        expect(screen.queryByRole("button", { name: "Sign out all phones" })).toBeNull();
    });

    it("tells two equal buttons apart for a screen reader", async () => {
        await shown(NEW, OLD);
        const [first, second] = screen.getAllByRole("button", { name: "Sign out" });
        expect(first).toHaveAccessibleDescription(/Dec 20, 2026/);
        expect(second).toHaveAccessibleDescription(/Nov 2, 2026/);
    });

    it("offers a retry when the list cannot be loaded", async () => {
        get.mockRejectedValueOnce(refused(500)).mockResolvedValue({ data: [NEW] });
        render();
        await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
        await waitFor(() => expect(rows()).toHaveLength(1));
    });

    it("explains a lost phone on a press too", async () => {
        await shown(NEW);
        screen.getByRole("button", { name: "Lost one?" }).focus();
        await userEvent.keyboard("{Enter}");
        expect(await screen.findByRole("tooltip")).toHaveTextContent(/within 30 minutes/);
    });
});

describe("signing out", () => {
    it("asks first, and a cancel sends nothing", async () => {
        await shown(NEW, OLD);
        await press(rows()[1], "Sign out");
        expect(await dialog()).toHaveTextContent(/Sign out this phone\?.*Nov 2, 2026/);
        await press(await dialog(), "Cancel");
        await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
        expect(del).not.toHaveBeenCalled();
        expect(rows()).toHaveLength(2);
    });

    it("signs out that one, says so and takes the row away", async () => {
        await shown(NEW, OLD);
        await press(rows()[1], "Sign out");
        get.mockResolvedValue({ data: [NEW] });
        await press(await dialog(), "Sign out");
        await waitFor(() => expect(rows()).toHaveLength(1));
        expect(del).toHaveBeenCalledExactlyOnceWith(`${URL}s2/`, expect.anything());
        expect(toasts).toHaveBeenCalledExactlyOnceWith("Phone signed out");
        expect(screen.getByText("Signed-in phones")).toHaveFocus();
    });

    it("signs out all of them", async () => {
        await shown(NEW, OLD);
        await userEvent.click(screen.getByRole("button", { name: "Sign out all phones" }));
        expect(await dialog()).toHaveTextContent(/This browser stays signed in/);
        get.mockResolvedValue({ data: [] });
        await press(await dialog(), "Sign out all phones");
        expect(await screen.findByText("No phone is signed in.")).toBeInTheDocument();
        expect(del).toHaveBeenCalledExactlyOnceWith(URL, expect.anything());
        expect(toasts).toHaveBeenCalledExactlyOnceWith("All phones signed out");
    });

    it("confirms it's you when the server wants it, then goes on", async () => {
        del.mockRejectedValueOnce(refused(403, "recent_auth_required"));
        post.mockImplementation(async (url: string) => {
            if (url !== "/user/confirm-password/") throw refused(404);
            return { data: { recent_auth_token: "fresh", expires_in: 600 } };
        });
        await shown(NEW);
        await press(rows()[0], "Sign out");
        await press(await dialog(), "Sign out");
        await userEvent.type(await screen.findByLabelText("Your password"), "pw");
        get.mockResolvedValue({ data: [] });
        await userEvent.click(screen.getByRole("button", { name: "Continue" }));
        expect(await screen.findByText("No phone is signed in.")).toBeInTheDocument();
        expect(del).toHaveBeenLastCalledWith(
            `${URL}s1/`,
            expect.objectContaining({ data: { recent_auth_token: "fresh" } })
        );
    });

    it("changes nothing when that is closed", async () => {
        del.mockRejectedValue(refused(403, "recent_auth_required"));
        post.mockRejectedValue(refused(404));
        await shown(NEW);
        await press(rows()[0], "Sign out");
        await press(await dialog(), "Sign out");
        await screen.findByLabelText("Your password");
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        await waitFor(() => expect(within(rows()[0]).getByRole("button")).toBeEnabled());
        expect(toasts).not.toHaveBeenCalled();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("takes a phone that is gone already as signed out", async () => {
        await shown(NEW);
        del.mockRejectedValue(refused(404));
        await press(rows()[0], "Sign out");
        get.mockResolvedValue({ data: [] });
        await press(await dialog(), "Sign out");
        expect(await screen.findByText("No phone is signed in.")).toBeInTheDocument();
        expect(toasts).toHaveBeenCalledExactlyOnceWith("Phone signed out");
    });

    it("claims nothing when the server has it switched off by now", async () => {
        await shown(NEW, OLD);
        del.mockRejectedValue(refused(404));
        await userEvent.click(screen.getByRole("button", { name: "Sign out all phones" }));
        get.mockRejectedValue(refused(404));
        await press(await dialog(), "Sign out all phones");
        await waitFor(() => expect(screen.queryByTestId("signed-in-phones")).toBeNull());
        expect(toasts).not.toHaveBeenCalled();
    });

    it("still says it failed when the list cannot be loaded either", async () => {
        await shown(NEW);
        del.mockRejectedValue(new AxiosError("offline"));
        await press(rows()[0], "Sign out");
        get.mockRejectedValue(new AxiosError("offline"));
        await press(await dialog(), "Sign out");
        expect(await screen.findByRole("alert")).toHaveTextContent(/Network error/);
        expect(rows()).toHaveLength(1);
    });

    it.each([
        [refused(429), /Too many attempts/],
        [refused(500), /Something went wrong/],
        [new AxiosError("offline"), /Network error/],
    ])("says what went wrong and keeps the row", async (error, wording) => {
        await shown(NEW);
        del.mockRejectedValue(error);
        await press(rows()[0], "Sign out");
        await press(await dialog(), "Sign out");
        expect(await screen.findByRole("alert")).toHaveTextContent(wording);
        expect(rows()).toHaveLength(1);
        expect(toasts).not.toHaveBeenCalled();
    });
});
