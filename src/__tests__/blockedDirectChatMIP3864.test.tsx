/**
 * A direct chat with somebody the reader blocked (MIP-3864): no text box, a line saying who is
 * blocked, and Unblock. Every other chat keeps its text box, and nothing changes while the switch
 * is off.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts } from "../components/ui/feedback/toastStore";
import { ChatEditorSection } from "../features/chat/components/shared/ChatEditorSection";
import { rememberBlock, resetBlocks } from "../features/safety/blockStore";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../components/editors/bnChatEditor", () => ({
    BnChatEditor: () => <div data-testid="text-box" />,
}));
vi.mock("../components/editors/bnThreadEditor", () => ({
    BnThreadEditor: () => <div data-testid="text-box" />,
}));
vi.mock("../components/editors/bnUpdateEditor", () => ({
    BnUpdateEditor: () => <div data-testid="edit-box" />,
}));
vi.mock("../components/editors/bnUpdateThreadEditor", () => ({
    BnUpdateThreadEditor: () => <div data-testid="edit-box" />,
}));

const chat = (chatType: number, userId = "u-2") => ({
    chatId: "ch-1",
    chatType,
    chatName: "Viktor",
    dmPartnerUser: { userId, userName: "Viktor (old name)" },
    messages: [],
});

type Over = Partial<React.ComponentProps<typeof ChatEditorSection>>;

const renderSection = (over: Over = {}) =>
    render(
        <CssVarsProvider>
            <ChatEditorSection
                {...({
                    chat: chat(1),
                    isInEdit: false,
                    myself: { userId: "u-1" },
                    useCM: {},
                    useTEM: {},
                    useUISM: {},
                    socket: null,
                    ...over,
                } as React.ComponentProps<typeof ChatEditorSection>)}
            />
            <ToastHost />
        </CssVarsProvider>
    );

const block = () =>
    act(() =>
        rememberBlock({
            person: { id: "u-2", name: "Viktor Hale" },
            blockedAt: "2026-12-25T00:00:00Z",
        })
    );

const notice = () => screen.queryByTestId("blocked-chat-notice");
const textBox = () => screen.queryByTestId("text-box");

let requests: string[] = [];

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());

beforeEach(() => {
    requests = [];
    server.use(
        http.delete("*/api/v3/blocks/:id/", ({ params }) => {
            requests.push(`DELETE ${params.id}`);
            return new HttpResponse(null, { status: 204 });
        })
    );
    setSafetySwitch(true);
});

afterEach(() => {
    cleanup();
    act(() => {
        resetBlocks();
        __resetToasts();
    });
    server.resetHandlers();
});

describe("a direct chat with a blocked person", () => {
    it("has the line and Unblock where the text box was, and gets the box back", async () => {
        block();
        renderSection();
        expect(textBox()).toBeNull();
        expect(notice()?.textContent).toBe("You blocked Viktor Hale.Unblock");
        // The phone's floating button keeps off it, as it does off a text box.
        expect(notice()?.getAttribute("data-fab-avoid")).toBe("composer");
        fireEvent.click(screen.getByRole("button", { name: "Unblock" }));
        await waitFor(() => expect(textBox()).toBeTruthy());
        expect(notice()).toBeNull();
        expect(requests).toEqual(["DELETE u-2"]);
        expect(await screen.findByText("Viktor Hale is unblocked.")).toBeTruthy();
    });

    it("changes the moment the person is blocked", () => {
        renderSection();
        expect(textBox()).toBeTruthy();
        block();
        expect(textBox()).toBeNull();
        expect(notice()).toBeTruthy();
    });

    it("stays closed and says so when unblocking did not work", async () => {
        server.use(
            http.delete("*/api/v3/blocks/:id/", () => new HttpResponse(null, { status: 500 }))
        );
        block();
        renderSection();
        fireEvent.click(screen.getByRole("button", { name: "Unblock" }));
        expect(await screen.findByText("Viktor Hale is still blocked. Try again.")).toBeTruthy();
        expect(notice()).toBeTruthy();
    });

    it("covers the chat's threads too", () => {
        block();
        renderSection({ isThread: true, chat: chat(1) as never, thread: chat(1) as never });
        expect(textBox()).toBeNull();
        expect(notice()).toBeTruthy();
    });

    it("lets a message already being edited be finished", () => {
        block();
        renderSection({ isInEdit: true, editTargetMessage: {} as never });
        expect(screen.getByTestId("edit-box")).toBeTruthy();
        expect(notice()).toBeNull();
    });

    it("lets go of a file dropped on it", () => {
        block();
        const clearPendingFiles = vi.fn();
        renderSection({ pendingFiles: [new File(["x"], "a.txt")], clearPendingFiles });
        expect(clearPendingFiles).toHaveBeenCalled();
    });
});

describe("every other chat", () => {
    it.each([
        ["a group of people with the blocked person", chat(4)],
        ["a group chat", chat(2)],
        ["a direct chat with somebody else", chat(1, "u-3")],
    ])("keeps its text box: %s", (_name, other) => {
        block();
        renderSection({ chat: other as never });
        expect(textBox()).toBeTruthy();
        expect(notice()).toBeNull();
    });

    it("keeps its text box while the switch is off", () => {
        setSafetySwitch(false);
        block();
        renderSection();
        expect(textBox()).toBeTruthy();
        expect(notice()).toBeNull();
    });
});
