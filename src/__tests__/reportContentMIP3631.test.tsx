/**
 * Report a message, a comment, a note or a person (MIP-3631): the menu item, and the dialog.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { UserProfile } from "../features/admin/components/modals/ModalUserProfile";
import { BubbleMoreMenu } from "../features/chat/components/bubbles/BubbleMoreMenu";
import { BubbleThreadMoreMenu } from "../features/chat/components/bubbles/BubbleThreadMoreMenu";
import { resetBlocks } from "../features/safety/blockStore";
import { ReportHost } from "../features/safety/ReportHost";
import { closeReport, openReport, type ReportTarget } from "../features/safety/reportStore";
import { runtimeConfigService } from "../services/runtimeConfig/runtimeConfigService";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

vi.mock("../features/chat/components/modals/ModalDeleteMessage", () => ({
    ModalDeleteMessage: () => null,
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../features/admin/services/loadTeamMemberInfo", () => ({
    loadTeamMemberInfo: vi.fn().mockResolvedValue(undefined),
}));

const MESSAGE_ID = "0b0a3a52-6a1e-4d0f-9a53-3c1d7f0f7a11";
const body = [{ type: "paragraph", content: [{ type: "text", text: "You are useless" }] }];

const message = (sender: Record<string, unknown> = {}) => ({
    messageId: 7,
    messageIdWithChatId: MESSAGE_ID,
    messageIdWithChatIdAndThreadId: MESSAGE_ID,
    content: body,
    numReplies: 0,
    taskId: null,
    isFlagged: false,
    tsSent: "2026-12-24T09:32:00Z",
    sender: { userId: "u-2", userName: "Viktor Hale", isSystemUser: false, ...sender },
});

const renderMenu = (kind: "main" | "thread", msg = message()) => {
    const common = {
        accessToken: "tok",
        flaggedMessages: [],
        isSent: false,
        message: msg as never,
        myself: { userId: "u-1", teamId: "t-1" } as never,
        setEditTargetMessage: vi.fn(),
        setFlaggedMessages: vi.fn(),
        setIsInEdit: vi.fn(),
        setUnwrapAll: vi.fn(),
        setUnwrapCode: vi.fn(),
        socket: null,
        unwrapAll: false,
        unwrapCode: false,
        useCM: { flaggedMessages: [] } as never,
    };
    render(
        <CssVarsProvider>
            {kind === "main" ? (
                <BubbleMoreMenu
                    {...common}
                    chat={{ chatId: "ch-1", chatType: 2 } as never}
                    replyHandler={vi.fn()}
                    setCurrentChat={vi.fn()}
                    usePM={{} as never}
                    useTM={{} as never}
                />
            ) : (
                <BubbleThreadMoreMenu
                    {...common}
                    currentMessageIndex={0}
                    setCurrentThreadChat={vi.fn()}
                    setTargetMessageIndex={vi.fn()}
                    thread={{ chatId: "ch-1", threadId: "th-1", chatType: 2 } as never}
                />
            )}
            <ReportHost />
            <ToastHost />
        </CssVarsProvider>
    );
    fireEvent.click(screen.getAllByRole("button").at(-1) as HTMLElement);
    return screen.getAllByRole("menuitem").map((el) => el.textContent);
};

const target: ReportTarget = {
    subject: "message",
    item: { kind: "message", messageId: MESSAGE_ID },
    person: { userId: "u-2", userName: "Viktor Hale" },
    quote: { tsSent: "2026-12-24T09:32:00Z", body },
};

const openDialog = async (over: Partial<ReportTarget> = {}) => {
    render(
        <CssVarsProvider>
            <ReportHost />
            <ToastHost />
        </CssVarsProvider>
    );
    act(() => openReport({ ...target, ...over }));
    return screen.findByRole("dialog");
};

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());

let requests: { method: string; path: string; body: unknown }[] = [];

beforeEach(() => {
    requests = [];
    resetBlocks();
    const log = async (request: Request) => {
        const text = await request.text();
        requests.push({
            method: request.method,
            path: new URL(request.url).pathname,
            body: text ? JSON.parse(text) : null,
        });
    };
    server.use(
        http.post("*/api/v3/reports/", async ({ request }) => {
            await log(request);
            return HttpResponse.json({ report: { id: "r1", goesTo: "team" } }, { status: 201 });
        }),
        http.post("*/api/v3/blocks/", async ({ request }) => {
            await log(request);
            return HttpResponse.json(
                { block: { person: { id: "u-2", name: "Viktor Hale" }, blockedAt: "2026-12-24" } },
                { status: 201 }
            );
        }),
        http.delete("*/api/v3/blocks/:id/", async ({ request }) => {
            await log(request);
            return new HttpResponse(null, { status: 204 });
        })
    );
});

afterEach(() => {
    act(() => closeReport());
    cleanup();
    server.resetHandlers();
    __resetToasts();
    document.getElementById("genos-toast-region")?.remove();
    vi.restoreAllMocks();
});

describe("the menu item", () => {
    it.each(["main", "thread"] as const)("is the last one (%s)", (kind) => {
        setSafetySwitch(true);
        expect(renderMenu(kind).at(-1)).toBe("Report message…");
    });

    it.each(["main", "thread"] as const)("is not there while the switch is off (%s)", (kind) => {
        setSafetySwitch(false);
        expect(renderMenu(kind).join()).not.toMatch(/report/i);
        expect(requests).toEqual([]);
    });

    it("is not offered on the reader's own words, on the app's, or before the server has them", () => {
        setSafetySwitch(true);
        for (const msg of [
            message({ userId: "u-1" }),
            message({ isSystemUser: true }),
            message({ userId: "", userName: "" }),
            { ...message(), messageIdWithChatId: "temp-1" },
        ]) {
            expect(renderMenu("main", msg).join()).not.toMatch(/report/i);
            cleanup();
        }
    });

    it("opens the dialog, which outlives the menu", async () => {
        setSafetySwitch(true);
        renderMenu("main");
        fireEvent.click(screen.getByRole("menuitem", { name: "Report message…" }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText("Viktor Hale")).toBeTruthy();
        expect(within(dialog).getByText("You are useless")).toBeTruthy();
    });
});

describe("a person's profile", () => {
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
    const renderProfile = (who: never) =>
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
                </CssVarsProvider>
            </MemoryRouter>
        );

    it("has a menu with Report person", () => {
        setSafetySwitch(true);
        renderProfile(user("u-2", "Viktor Hale"));
        fireEvent.click(screen.getByRole("button", { name: "More options" }));
        expect(screen.getByRole("menuitem", { name: "Report person…" })).toBeTruthy();
    });

    it.each([
        ["with the switch off", false, "u-2"],
        ["on the reader's own", true, "u-1"],
    ])("has no menu %s", (_name, on, id) => {
        setSafetySwitch(on);
        renderProfile(user(id, "Somebody"));
        expect(screen.queryByRole("button", { name: "More options" })).toBeNull();
    });
});

describe("the dialog", () => {
    const send = () => fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

    beforeEach(() => setSafetySwitch(true));

    it("needs a reason, sends the ids only, and says who got it", async () => {
        const dialog = await openDialog();
        expect(screen.getByRole("button", { name: "Send report" })).toHaveProperty(
            "disabled",
            true
        );
        expect(within(dialog).getByRole("switch")).toHaveProperty("checked", false);
        pick("Harassment or bullying");
        fireEvent.change(screen.getByLabelText("Note (optional)"), {
            target: { value: " third time " },
        });
        send();
        expect(await screen.findByText("Report sent to your team's managers.")).toBeTruthy();
        expect(screen.queryByRole("dialog")).toBeNull();
        // Nobody was blocked: the switch starts off.
        expect(requests).toEqual([
            {
                method: "POST",
                path: "/api/v3/reports/",
                body: {
                    item: { kind: "message", messageId: MESSAGE_ID },
                    reason: "harassment",
                    note: "third time",
                    toSupport: false,
                },
            },
        ]);
    });

    it("links the community rules, in a new tab", async () => {
        await openDialog();
        const rules = screen.getByRole("link", { name: "Community Rules" });
        expect(rules).toHaveAttribute("href", "/community-rules");
        expect(rules).toHaveAttribute("target", "_blank");
    });

    it("gives the note its own direction only once there is text", async () => {
        const dialog = await openDialog();
        const field = dialog.querySelector("textarea")!;
        // `auto` on an empty field reads left to right, the placeholder too, in Arabic.
        expect(field).not.toHaveAttribute("dir");
        fireEvent.change(field, { target: { value: "Third time this week" } });
        expect(field).toHaveAttribute("dir", "auto");
    });

    it("says before sending that support answers some reasons, and lets go of it again", async () => {
        const dialog = await openDialog();
        const sendTo = within(dialog).getByRole("combobox");
        expect(sendTo.textContent).toBe("Team managers");
        pick("Hate or threats");
        expect(sendTo.textContent).toBe("Genos support");
        expect(sendTo).toHaveProperty("disabled", true);
        pick("Spam or scam");
        expect(sendTo.textContent).toBe("Team managers");
        expect(sendTo).toHaveProperty("disabled", false);
    });

    it("can be sent to support instead of the team", async () => {
        const dialog = await openDialog();
        pick("Spam or scam");
        fireEvent.click(within(dialog).getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "Genos support" }));
        send();
        await waitFor(() => expect(requests).toHaveLength(1));
        expect(requests[0].body).toMatchObject({ toSupport: true });
    });

    it.each([
        { kind: "note_comment", noteType: 1, noteId: 3, commentId: "c1" } as const,
        { kind: "task_body_comment", taskId: 42, commentId: "c1" } as const,
    ])("offers the same choice for a comment inside a document ($kind)", async (item) => {
        const dialog = await openDialog({ subject: "comment", item });
        const sendTo = within(dialog).getByRole("combobox");
        expect(sendTo.textContent).toBe("Team managers");
        expect(sendTo).toHaveProperty("disabled", false);
    });

    it("blocks with the same tap when asked, and can take it back", async () => {
        const dialog = await openDialog();
        pick("Spam or scam");
        fireEvent.click(within(dialog).getByRole("switch"));
        send();
        expect(await screen.findByText(/Viktor Hale is blocked\./)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Undo block" }));
        expect(await screen.findByText("Viktor Hale is unblocked.")).toBeTruthy();
        expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual([
            "POST /api/v3/reports/",
            "POST /api/v3/blocks/",
            "DELETE /api/v3/blocks/u-2/",
        ]);
        expect(requests[1].body).toEqual({ userId: "u-2" });
    });

    it("does not offer to block somebody who is already blocked", async () => {
        const blocked = { person: { id: "u-2", name: "Viktor Hale" }, blockedAt: "2026-12-24" };
        server.use(http.get("*/api/v3/blocks/", () => HttpResponse.json({ blocks: [blocked] })));
        const dialog = await openDialog();
        await waitFor(() =>
            expect(within(dialog).queryByRole("switch", { name: /Also block/ })).toBeNull()
        );
        fireEvent.click(within(dialog).getByRole("radio", { name: "Spam or scam" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
        await waitFor(() => expect(requests.map((r) => r.path)).toEqual(["/api/v3/reports/"]));
    });

    it("says so when the report went through but the block did not", async () => {
        server.use(http.post("*/api/v3/blocks/", () => new HttpResponse(null, { status: 500 })));
        const dialog = await openDialog();
        pick("Spam or scam");
        fireEvent.click(within(dialog).getByRole("switch"));
        send();
        expect(await screen.findByText(/Viktor Hale is not blocked yet\./)).toBeTruthy();
        expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    });

    it.each([
        [429, "report_limit", /today's limit/],
        [404, "not_found", /no longer there/],
        [500, undefined, /was not sent/],
    ])("stays open and says why it was refused (%s)", async (status, code, text) => {
        server.use(
            http.post("*/api/v3/reports/", () =>
                HttpResponse.json({ error: "x", code }, { status })
            )
        );
        await openDialog();
        pick("Something else");
        send();
        expect(await screen.findByText(text)).toBeTruthy();
        expect(screen.getByRole("dialog")).toBeTruthy();
    });
});

describe("the switch", () => {
    const normalize = (raw: unknown) =>
        (
            runtimeConfigService as unknown as {
                _normalize: (raw: unknown) => Record<string, unknown>;
            }
        )._normalize(raw);

    it("is on only when the server says so, and never throws on a strange answer", () => {
        expect(normalize({})).not.toHaveProperty("report_and_block");
        expect(
            normalize({ report_and_block: "yes", report_reasons_to_support: ["hate"] })
        ).not.toHaveProperty("report_reasons_to_support");
        expect(
            normalize({ report_and_block: true, report_reasons_to_support: ["hate", 3] })
        ).toMatchObject({ report_and_block: true, report_reasons_to_support: ["hate"] });
        expect(normalize({ report_and_block: true })).toMatchObject({
            report_reasons_to_support: [],
        });
    });
});
