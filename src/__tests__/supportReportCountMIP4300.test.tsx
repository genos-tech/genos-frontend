/**
 * MIP-4300: a report waiting for Genos support counts on the Requests tab and the Inbox icon until
 * it is answered, once only, and the list is read once for all of them.
 */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { requestInboxResync } from "../features/inbox/inboxResyncEvent";
import { SUPPORT_REREAD_AFTER_MS } from "../features/safety/answer/useSupportReports";
import { useInboxManagement } from "../hooks/inbox/useInboxManagement";
import type { InboxItemProps } from "../types/common";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

const popInboxItems = vi.hoisted(() => vi.fn());
vi.mock("../features/inbox/services/popInboxItems", () => ({ popInboxItems }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));

/** A request row, as the Inbox of the team's owner has for a report. */
const inboxRow = (reportId: string, requestStatus = "pending") =>
    ({
        itemId: 1,
        itemType: 7,
        isRead: true,
        requestStatus,
        itemBody: [],
        itemOptionals: { report_id: reportId },
        tsSent: "2026-12-23T00:00:00Z",
    }) as unknown as InboxItemProps;

let waiting: string[] = [];
let reads = 0;
/** What the server says about the account; an older server says nothing. */
let isSupport: boolean | undefined;

const start = async (rows: InboxItemProps[] = []) => {
    popInboxItems.mockResolvedValue(rows);
    const hook = renderHook(() => useInboxManagement());
    await waitFor(() => expect(hook.result.current.inboxItems).toHaveLength(rows.length));
    return hook;
};
const counts = (hook: Awaited<ReturnType<typeof start>>) => ({
    icon: hook.result.current.unReadInboxItemCount,
    requests: hook.result.current.unReadRequestCount,
});
const comeBack = () => act(() => void document.dispatchEvent(new Event("visibilitychange")));

beforeAll(() => server.listen());
afterAll(() => server.close());
beforeEach(() => {
    popInboxItems.mockReset();
    waiting = ["a", "b"];
    reads = 0;
    isSupport = undefined;
    setSafetySwitch(true);
    server.use(
        http.get("*/api/v3/reports/", () => {
            reads += 1;
            return HttpResponse.json({
                reports: waiting.map((id) => ({ id })),
                nextBefore: null,
                isSupport,
            });
        })
    );
});
afterEach(() => {
    cleanup();
    server.resetHandlers();
    vi.useRealTimers();
});

describe("reports waiting for Genos support", () => {
    it("count on the Requests tab and the Inbox icon, from one read", async () => {
        const hook = await start();
        await waitFor(() => expect(counts(hook)).toEqual({ icon: 2, requests: 2 }));
        // Opening the tab right after does not ask again.
        await act(() => hook.result.current.support!.refresh());
        expect(reads).toBe(1);
    });

    it("count once when the report is an Inbox row too, also after the row is answered", async () => {
        const hook = await start([inboxRow("a")]);
        await waitFor(() => expect(counts(hook)).toEqual({ icon: 2, requests: 2 }));
        popInboxItems.mockResolvedValue([inboxRow("a", "approved")]);
        await act(() => hook.result.current.funcSetInboxItems());
        expect(counts(hook)).toEqual({ icon: 1, requests: 1 });
    });

    it("leave the count as soon as they are answered there, and the card stays", async () => {
        const hook = await start();
        await waitFor(() => expect(counts(hook).icon).toBe(2));
        act(() => hook.result.current.support!.list!.onSettled("a"));
        expect(counts(hook)).toEqual({ icon: 1, requests: 1 });
        expect(hook.result.current.support!.list!.rows).toHaveLength(2);
    });

    it("are read again on coming back, so one answered elsewhere leaves the count", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const hook = await start();
        await waitFor(() => expect(counts(hook).icon).toBe(2));
        waiting = ["b"];
        comeBack();
        expect(reads).toBe(1);
        vi.setSystemTime(Date.now() + SUPPORT_REREAD_AFTER_MS);
        comeBack();
        await waitFor(() => expect(counts(hook).icon).toBe(1));
        expect(reads).toBe(2);
    });

    it("cost everybody else the one read, also on coming back", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        waiting = [];
        const hook = await start();
        await waitFor(() => expect(reads).toBe(1));
        vi.setSystemTime(Date.now() + SUPPORT_REREAD_AFTER_MS);
        comeBack();
        expect(reads).toBe(1);
        expect(counts(hook)).toEqual({ icon: 0, requests: 0 });
        expect(hook.result.current.support!.list).toBeNull();
    });

    it("include a new one as soon as the server says the Inbox changed, for support", async () => {
        isSupport = true;
        waiting = [];
        const hook = await start();
        await waitFor(() => expect(reads).toBe(1));
        // The list is on its way: let it arrive before the signal.
        await act(() => new Promise((done) => setTimeout(done, 20)));
        waiting = ["new"];
        act(() => void requestInboxResync("server"));
        await waitFor(() => expect(counts(hook)).toEqual({ icon: 1, requests: 1 }));
        expect(reads).toBe(2);
    });

    it("are not read again by that signal for anybody else", async () => {
        isSupport = false;
        waiting = [];
        await start();
        await waitFor(() => expect(reads).toBe(1));
        await act(() => new Promise((done) => setTimeout(done, 20)));
        act(() => void requestInboxResync("server"));
        await act(() => new Promise((done) => setTimeout(done, 20)));
        expect(reads).toBe(1);
    });

    it("are not asked about while report and block is off", async () => {
        setSafetySwitch(false);
        const hook = await start();
        expect(reads).toBe(0);
        expect(counts(hook)).toEqual({ icon: 0, requests: 0 });
    });
});
