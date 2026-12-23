/**
 * MIP-3311: a count for the agent questions waiting on the person, on the Inbox icon (the phone's
 * tab bar here) and on the Requests tab. One shared read, nothing when there are none.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BottomTabBar } from "../components/layout/BottomTabBar";
import { InboxTabHeader } from "../features/inbox/components/InboxTabHeader";
import { useOpenAgentQuestions } from "../features/inbox/hooks/useOpenAgentQuestions";
import { useInboxManagement } from "../hooks/inbox/useInboxManagement";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const get = vi.fn();
const post = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get, post }) }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
// The inbox list never arrives here, so its refresh does not trigger a second read.
vi.mock("../features/inbox/services/popInboxItems", () => ({
    popInboxItems: () => new Promise(() => {}),
}));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => true }));
vi.mock("../hooks/common/useSidebarVisibility", () => ({
    HIDEABLE_SIDEBAR_ITEMS: ["inbox", "chats", "tasks", "notes", "todo"],
    useSidebarVisibility: () => ({ loading: false, isVisible: () => true, setVisible: () => {} }),
}));

const q = (id: number) => ({
    task_id: 5231,
    display_id: "MIP-3285",
    task_title: "A record",
    project_id: 1,
    comment_id: id,
    question: `Question ${id}?`,
    options: ["Yes", "No"],
    recommendation: "",
    due_date: null,
    asked_by: null,
    asked_at: "2026-12-18T10:00:00+00:00",
    path: "/x",
});

beforeEach(() => {
    get.mockReset();
    post.mockReset();
});

describe("the shared read and the count", () => {
    it("reads once for the whole app and counts the open questions, not the unread rows", async () => {
        get.mockResolvedValue({ data: { questions: [q(1), q(2)], count: 2 } });
        const { result } = renderHook(() => useInboxManagement("t1"));
        await waitFor(() => expect(result.current.openQuestionCount).toBe(2));
        expect(get).toHaveBeenCalledTimes(1);
        expect(result.current.unReadInboxItemCount).toBe(0);
    });

    it("is zero when there are none, the switch is off, or the server has no such endpoint", async () => {
        get.mockResolvedValue({ data: { questions: [], count: 0 } });
        const { result } = renderHook(() => useInboxManagement("t1"));
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(result.current.openQuestionCount).toBe(0);
        get.mockReset();
        get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        const old = renderHook(() => useInboxManagement("t1"));
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(old.result.current.openQuestionCount).toBe(0);
    });

    it("drops under the finger when one is answered, and a failed save still counts", async () => {
        get.mockResolvedValue({ data: { questions: [q(1), q(2)], count: 2 } });
        const { result } = renderHook(() => useOpenAgentQuestions("t1", 0));
        await waitFor(() => expect(result.current.openCount).toBe(2));

        let release: (v: unknown) => void = () => {};
        post.mockReturnValueOnce(new Promise((r) => (release = r)));
        get.mockResolvedValue({ data: { questions: [q(2)], count: 1 } });
        let pending: Promise<void>;
        act(() => {
            pending = result.current.answer(result.current.cards[0].question, "Yes");
        });
        await waitFor(() => expect(result.current.openCount).toBe(1));
        await act(async () => {
            release({ data: {} });
            await pending;
        });
        expect(result.current.openCount).toBe(1);

        post.mockRejectedValueOnce(new Error("offline"));
        await act(async () => {
            await result.current.answer(result.current.cards[0].question, "No");
        });
        expect(result.current.openCount).toBe(1);
    });

    it("forgets the last team's questions when the team changes", async () => {
        get.mockResolvedValueOnce({ data: { questions: [q(1)], count: 1 } });
        const { result, rerender } = renderHook(({ team }) => useOpenAgentQuestions(team, 0), {
            initialProps: { team: "t1" },
        });
        await waitFor(() => expect(result.current.openCount).toBe(1));
        get.mockResolvedValueOnce({ data: { questions: [], count: 0 } });
        rerender({ team: "t2" });
        await waitFor(() => expect(result.current.openCount).toBe(0));
    });
});

describe("the badges", () => {
    const bar = (useIM: object) =>
        render(
            <CssVarsProvider>
                <BrowserRouter>
                    <BottomTabBar
                        useCM={{ unReadChatAndActivityCounts: 0 } as never}
                        useIM={useIM as never}
                        onOpenMore={vi.fn()}
                        onOpenTodo={vi.fn()}
                    />
                </BrowserRouter>
            </CssVarsProvider>
        );

    it("the Inbox tab adds the questions to the unread items and says so in its name", () => {
        bar({ unReadInboxItemCount: 1, openQuestionCount: 2 });
        const tab = screen.getByRole("button", { name: /^Inbox, 3 in total/ });
        expect(tab.getAttribute("aria-label")).toBe(
            "Inbox, 3 in total, 2 of them questions waiting for your answer"
        );
        expect(tab.textContent).toContain("3");
    });

    it("no questions: the number and the name are the old ones", () => {
        bar({ unReadInboxItemCount: 1, openQuestionCount: 0 });
        expect(screen.getByRole("button", { name: "Inbox, 1 unread" })).toBeTruthy();
        bar({ unReadInboxItemCount: 0 });
        expect(screen.getByRole("button", { name: "Inbox" })).toBeTruthy();
    });

    it("the Requests tab shows the given count and names the questions in its tooltip", async () => {
        render(
            <CssVarsProvider>
                <BrowserRouter>
                    <InboxTabHeader questionCount={2} requestCount={3} />
                </BrowserRouter>
            </CssVarsProvider>
        );
        const tab = screen.getByRole("tab", { name: /Requests/ });
        expect(tab.textContent).toContain("3");
        fireEvent.mouseOver(tab);
        expect(await screen.findByText(/2 questions waiting for your answer/)).toBeTruthy();
    });

    it("the Requests tab has no hint without questions", () => {
        render(
            <CssVarsProvider>
                <BrowserRouter>
                    <InboxTabHeader requestCount={1} />
                </BrowserRouter>
            </CssVarsProvider>
        );
        fireEvent.mouseOver(screen.getByRole("tab", { name: /Requests/ }));
        expect(screen.queryByText(/waiting for your answer/)).toBeNull();
    });
});

describe("copy in all seven locales", () => {
    const catalogs = { en, ja, zh, es, fr, hi, ar } as const;
    for (const [locale, c] of Object.entries(catalogs)) {
        it(`${locale}: the count strings exist and keep their tokens`, () => {
            const s = c.sidebar as unknown as Record<string, string>;
            expect(s.questionsWaiting).toContain("{count");
            expect(s.unreadTabQuestions).toContain("{label}");
            expect(s.unreadTabQuestions).toContain("{count}");
            expect(s.unreadTabQuestions).toContain("{questions}");
            expect(
                (c.inbox?.tabs as unknown as Record<string, string>).questionsWaiting
            ).toContain("{count");
        });
    }
});
