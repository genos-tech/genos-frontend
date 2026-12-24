/**
 * Block and unblock a person from their profile, and "Blocked people" in Settings (MIP-3631).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
import { BlockedPeopleSection } from "../features/safety/BlockedPeopleSection";
import { isBlockedPerson, noteBlocksChanged, resetBlocks } from "../features/safety/blockStore";
import { ReportHost } from "../features/safety/ReportHost";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../features/admin/services/loadTeamMemberInfo", () => ({
    loadTeamMemberInfo: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => <span /> }));

const user = (userId: string, userName: string) =>
    ({
        teamId: "t-1",
        userId,
        userName,
        userEmail: "",
        avatarImgPath: "",
        tsJoined: "",
        tsLastSeen: "",
        customStatus: "",
    }) as never;
const row = (id: string, name: string, blockedAt = "2026-12-24T03:44:00Z") => ({
    person: { id, name, avatarImgPath: "", isDeleted: false },
    blockedAt,
});

let blocks: ReturnType<typeof row>[] = [];
let requests: string[] = [];

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());
beforeEach(() => {
    blocks = [];
    requests = [];
    const seen = (request: Request) =>
        requests.push(`${request.method} ${new URL(request.url).pathname}`);
    server.use(
        http.get("*/api/v3/blocks/", ({ request }) => {
            seen(request);
            return HttpResponse.json({ blocks });
        }),
        http.post("*/api/v3/blocks/", ({ request }) => {
            seen(request);
            return HttpResponse.json({ block: row("u-2", "Viktor Hale") }, { status: 201 });
        }),
        http.delete("*/api/v3/blocks/:id/", ({ request }) => {
            seen(request);
            return new HttpResponse(null, { status: 204 });
        })
    );
});
afterEach(() => {
    cleanup();
    act(() => resetBlocks());
    server.resetHandlers();
    __resetToasts();
    document.getElementById("genos-toast-region")?.remove();
    vi.restoreAllMocks();
});

const renderProfile = (who = user("u-2", "Viktor Hale")) =>
    render(
        <MemoryRouter>
            <CssVarsProvider>
                <UserProfile
                    isYou={false}
                    myself={user("u-1", "Mika Lund")}
                    setMyself={vi.fn()}
                    setOpenUserProfile={vi.fn()}
                    socket={null}
                    useCM={{} as never}
                    user={who}
                    useUISM={{} as never}
                    openUserProfile
                />
                <ToastHost />
            </CssVarsProvider>
        </MemoryRouter>
    );
const openMenu = () => {
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    return screen.getAllByRole("menuitem").map((el) => el.textContent);
};

describe("on a profile", () => {
    it("asks first, blocks, and offers to take it back", async () => {
        setSafetySwitch(true);
        renderProfile();
        expect(openMenu()).toEqual(["Report person…", "Block…"]);
        // One line above the two of them, none between.
        expect(within(screen.getByRole("menu")).queryAllByRole("separator")).toHaveLength(0);
        fireEvent.click(screen.getByRole("menuitem", { name: "Block…" }));

        const dialog = await screen.findByRole("alertdialog", { name: "Block Viktor Hale?" });
        expect(
            within(dialog)
                .getAllByRole("listitem")
                .map((li) => li.textContent)
        ).toEqual([
            "No direct messages or calls",
            "No mentions or notifications",
            "Messages in shared chats are folded",
        ]);
        expect(requests).not.toContain("POST /api/v3/blocks/");
        fireEvent.click(within(dialog).getByRole("button", { name: "Block" }));

        expect(await screen.findByText("Viktor Hale is blocked.")).toBeTruthy();
        expect(screen.queryByRole("alertdialog")).toBeNull();
        expect(openMenu()).toEqual(["Report person…", "Unblock"]);

        fireEvent.click(screen.getByRole("button", { name: "Undo block" }));
        expect(await screen.findByText("Viktor Hale is unblocked.")).toBeTruthy();
        expect(requests).toContain("DELETE /api/v3/blocks/u-2/");
    });

    it("offers Unblock on someone who is already blocked", async () => {
        setSafetySwitch(true);
        blocks = [row("u-2", "Viktor Hale")];
        renderProfile();
        await waitFor(() => expect(requests).toEqual(["GET /api/v3/blocks/"]));
        openMenu();
        fireEvent.click(await screen.findByRole("menuitem", { name: "Unblock" }));
        expect(await screen.findByText("Viktor Hale is unblocked.")).toBeTruthy();
    });

    it("stays open and says so when the block did not work", async () => {
        setSafetySwitch(true);
        server.use(
            http.post("*/api/v3/blocks/", () =>
                HttpResponse.json({ error: "x", code: "block_limit" }, { status: 409 })
            )
        );
        renderProfile();
        openMenu();
        fireEvent.click(screen.getByRole("menuitem", { name: "Block…" }));
        const dialog = await screen.findByRole("alertdialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Block" }));
        expect(await within(dialog).findByText(/as many people as you can/)).toBeTruthy();
    });

    it.each([
        ["while the switch is off", false, "u-2"],
        ["on the reader's own", true, "u-1"],
    ])("offers nothing %s", async (_name, on, id) => {
        setSafetySwitch(on);
        renderProfile(user(id, "Somebody"));
        expect(screen.queryByRole("button", { name: "More options" })).toBeNull();
        if (!on) expect(requests).toEqual([]);
    });
});

describe("Blocked people", () => {
    const renderSection = () =>
        render(
            <CssVarsProvider>
                <BlockedPeopleSection />
                <ToastHost />
            </CssVarsProvider>
        );

    it("lists them, the newest first, and lets each one go", async () => {
        setSafetySwitch(true);
        blocks = [
            row("u-3", "Omar Reyes", "2026-12-01T03:44:00Z"),
            row("u-2", "Viktor Hale", "2026-12-24T03:44:00Z"),
        ];
        renderSection();
        const items = await screen.findAllByRole("listitem");
        expect(items.map((li) => li.textContent)).toEqual([
            "Viktor HaleSince Dec 24, 2026Unblock",
            "Omar ReyesSince Dec 1, 2026Unblock",
        ]);
        fireEvent.click(within(items[0]).getByRole("button", { name: "Unblock" }));
        await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
        expect(requests).toEqual(["GET /api/v3/blocks/", "DELETE /api/v3/blocks/u-2/"]);
        expect(document.activeElement?.textContent).toBe("Blocked people");
    });

    it("says when there is nobody, and when the list did not load", async () => {
        setSafetySwitch(true);
        renderSection();
        expect(await screen.findByText("You haven't blocked anyone.")).toBeTruthy();
        cleanup();
        act(() => resetBlocks());

        server.use(http.get("*/api/v3/blocks/", () => new HttpResponse(null, { status: 500 })));
        renderSection();
        expect(await screen.findByText("The list of blocked people didn't load.")).toBeTruthy();
        server.resetHandlers();
        server.use(
            http.get("*/api/v3/blocks/", () =>
                HttpResponse.json({ blocks: [row("u-2", "Viktor")] })
            )
        );
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByText("Viktor")).toBeTruthy();
    });

    it("shows and asks nothing while the switch is off", async () => {
        setSafetySwitch(false);
        const { container } = renderSection();
        await act(() => new Promise<void>((r) => setTimeout(r, 20)));
        expect(container.querySelector("[data-testid=blocked-people]")).toBeNull();
        expect(requests).toEqual([]);
    });
});

describe("the list for the whole app", () => {
    const reads = () => requests.filter((r) => r === "GET /api/v3/blocks/").length;

    it("is tried again when it did not load, and read again on coming back online", async () => {
        setSafetySwitch(true);
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
            const asked = vi.fn();
            server.use(
                http.get("*/api/v3/blocks/", () => {
                    asked();
                    return asked.mock.calls.length === 1
                        ? new HttpResponse(null, { status: 500 })
                        : HttpResponse.json({ blocks: [row("u-2", "Viktor")] });
                })
            );
            render(<ReportHost />);
            await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
            expect(isBlockedPerson("u-2")).toBe(false);
            await vi.waitFor(async () => {
                await act(() => vi.advanceTimersByTimeAsync(30_000));
                expect(isBlockedPerson("u-2")).toBe(true);
            });
        } finally {
            vi.useRealTimers();
        }
        server.resetHandlers();
        server.use(http.get("*/api/v3/blocks/", () => HttpResponse.json({ blocks: [] })));
        act(() => void window.dispatchEvent(new Event("online")));
        await waitFor(() => expect(isBlockedPerson("u-2")).toBe(false));
    });

    it("is read again when another device changed it", async () => {
        setSafetySwitch(true);
        render(<ReportHost />);
        await waitFor(() => expect(reads()).toBe(1));
        act(() => void noteBlocksChanged());
        await waitFor(() => expect(reads()).toBe(2));
    });

    it("is not read while the switch is off, not even on coming back", async () => {
        setSafetySwitch(false);
        render(<ReportHost />);
        act(() => void window.dispatchEvent(new Event("online")));
        await act(() => new Promise<void>((r) => setTimeout(r, 20)));
        expect(reads()).toBe(0);
    });
});
