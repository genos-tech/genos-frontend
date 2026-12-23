/**
 * "Try the demo" in one click (MIP-3256). The press marks the link and the tab; the sign-in form
 * starts the demo only when both marks are there, once. A bare address starts nothing.
 */

import { StrictMode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "../context/authState";
import { SignInForm } from "../features/admin/components/SignInForm";
import { LpShell } from "../lp/kit/LpShell";
import { nonAuthApi } from "../services/api";
import { armDemoLink, hasDemoIntent, takeDemoIntent } from "../utils/demoIntent";

vi.mock("../services/api", () => ({ nonAuthApi: vi.fn() }));
vi.mock("../db/utils", () => ({
    DatabaseUtils: { clearTeamScopedStores: vi.fn(async () => undefined) },
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: vi.fn(),
}));

const DEMO = {
    access: "t",
    username: "Demo",
    user_id: "9",
    team_id: "7",
    team_name: "Demo Team",
    is_demo: true,
    lang: "en",
};

const pressedDemo = () => {
    window.history.replaceState(null, "", "/signin?lang=en&demo=1");
    sessionStorage.setItem("genos-demo-intent", String(Date.now()));
};

const renderForm = () =>
    render(
        <StrictMode>
            <CssVarsProvider>
                <MemoryRouter initialEntries={["/signin"]}>
                    <SignInForm />
                </MemoryRouter>
            </CssVarsProvider>
        </StrictMode>
    );

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/signin");
    vi.mocked(useAuth).mockReturnValue({ setAccessToken: vi.fn() } as never);
});

describe("the press", () => {
    it("marks the link and the tab", () => {
        const link = document.createElement("a");
        link.href = "https://genosai.dev/signin?lang=ja";
        armDemoLink(link);
        expect(link.href).toBe("https://genosai.dev/signin?lang=ja&demo=1");
        window.history.replaceState(null, "", "/signin?lang=ja&demo=1");
        expect(hasDemoIntent()).toBe(true);
        expect(takeDemoIntent()).toBe(true);
        expect(window.location.search).toBe("?lang=ja");
        expect(takeDemoIntent()).toBe(false);
    });

    it("ignores a mark that was left unused", () => {
        window.history.replaceState(null, "", "/signin?demo=1");
        sessionStorage.setItem("genos-demo-intent", String(Date.now() - 61_000));
        expect(hasDemoIntent()).toBe(false);
    });

    it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }])(
        "leaves a press that opens elsewhere alone (%o)",
        (modifier) => {
            render(
                <MemoryRouter>
                    <LpShell active="home">
                        {() => (
                            <a
                                data-cta="hero_try_demo"
                                href="https://genosai.dev/signin"
                                onClick={(event) => event.preventDefault()}
                            >
                                go
                            </a>
                        )}
                    </LpShell>
                </MemoryRouter>
            );
            fireEvent.click(screen.getByText("go"), modifier);
            expect(screen.getByText("go").getAttribute("href")).toBe("https://genosai.dev/signin");
            expect(sessionStorage.getItem("genos-demo-intent")).toBeNull();
        }
    );

    it.each(["nav_try_demo", "menu_try_demo", "hero_try_demo"])(
        "is heard by the marketing frame for %s",
        (cta) => {
            render(
                <MemoryRouter>
                    <LpShell active="home">
                        {() => (
                            <a
                                data-cta={cta}
                                href="https://genosai.dev/signin"
                                onClick={(event) => event.preventDefault()}
                            >
                                go
                            </a>
                        )}
                    </LpShell>
                </MemoryRouter>
            );
            fireEvent.click(screen.getByText("go"));
            expect(screen.getByText("go").getAttribute("href")).toMatch(/\?demo=1$/);
        }
    );
});

describe("the sign-in page", () => {
    it("starts the demo once, showing only the setting-up state", async () => {
        const post = vi.fn(() => new Promise(() => undefined));
        vi.mocked(nonAuthApi).mockReturnValue({ post } as never);
        pressedDemo();
        renderForm();
        expect(screen.getByRole("status")).toHaveTextContent("Setting up demo…");
        expect(screen.queryByRole("button", { name: /try with demo user/i })).toBeNull();
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(post).toHaveBeenCalledWith("/user/demo/", { lang: "en" });
        expect(window.location.search).toBe("?lang=en");
    });

    it("puts the form and the reason back when the server refuses", async () => {
        const post = vi
            .fn()
            .mockRejectedValue({ isAxiosError: true, response: { status: 429, data: {} } });
        vi.mocked(nonAuthApi).mockReturnValue({ post } as never);
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        pressedDemo();
        renderForm();
        expect(await screen.findByText(/too many demo sign-ins/i)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /try with demo user/i })).toBeEnabled();
    });

    it("starts nothing from the address alone", async () => {
        window.history.replaceState(null, "", "/signin?demo=1");
        const post = vi.fn(async () => ({ data: DEMO }));
        vi.mocked(nonAuthApi).mockReturnValue({ post } as never);
        renderForm();
        expect(screen.getByRole("button", { name: /try with demo user/i })).toBeInTheDocument();
        expect(post).not.toHaveBeenCalled();
    });
});
