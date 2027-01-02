/**
 * Answer a report from the Inbox (MIP-3631): the card, its three answers, and support's own list.
 */
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { pickConfig } from "../features/inbox/components/inboxItemConfig";
import { InboxReportCard } from "../features/inbox/components/InboxReportCard";
import { isUnreadItem } from "../features/inbox/utils/inboxItemTypes";
import { answerDeadline } from "../features/safety/answer/answerDeadline";
import { SupportReports } from "../features/safety/answer/SupportReports";
import { useSupportReports } from "../features/safety/answer/useSupportReports";
import type { InboxItemProps } from "../types/common";
import { setSafetySwitch } from "./helpers/safetySwitch";
import { server } from "./msw/server";

const stored = vi.hoisted(() => ({ resyncs: 0, rows: [] as unknown[] }));
vi.mock("../features/inbox/inboxResyncEvent", () => ({
    requestInboxResync: async () => void (stored.resyncs += 1),
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("../features/admin/services/addInboxItem", () => ({
    addInboxItem: async (row: unknown) => {
        stored.rows.push(row);
        return null;
    },
}));

const person = (id: string, name: string) => ({ id, name, avatarImgPath: "", isDeleted: false });
const report = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    item: { kind: "message", messageId: "m-1" },
    reason: "harassment",
    team: { id: "t-1", name: "Product & Design" },
    goesTo: "team",
    escalatedAt: null,
    status: "open",
    outcome: null,
    createdAt: new Date().toISOString(),
    answeredAt: null,
    answeredBy: null,
    reporter: person("u-1", "Mika Lund"),
    reportedPerson: person("u-2", "Viktor Hale"),
    canDeleteItem: true,
    note: "Third time this week.",
    copy: {
        text: "You are useless",
        truncated: false,
        files: [{ name: "plan.pdf", type: "application/pdf", sizeBytes: 3 }],
        chatId: "ch-1",
        sentAt: "2026-12-24T03:30:27Z",
    },
    ...over,
});
const answered = (id: string, outcome: string) =>
    report(id, {
        status: "answered",
        outcome,
        canDeleteItem: false,
        answeredBy: person("u-9", "Sana Okafor"),
    });

// Each test has its own report: the cards remember what they read.
let id = 0;
let reports: Record<string, unknown> = {};
let requests: { path: string; body?: unknown }[] = [];
const path = (request: Request) =>
    `${request.method} ${new URL(request.url).pathname}${new URL(request.url).search}`;

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterAll(() => server.close());
beforeEach(() => {
    id += 1;
    reports = { [`r${id}`]: report(`r${id}`) };
    requests = [];
    stored.rows = [];
    stored.resyncs = 0;
    setSafetySwitch(true);
    server.use(
        http.get("*/api/v3/reports/:id/", ({ request, params }) => {
            requests.push({ path: path(request) });
            const found = reports[String(params.id)];
            return found
                ? HttpResponse.json({ report: found })
                : HttpResponse.json({ error: "x" }, { status: 404 });
        }),
        http.post("*/api/v3/reports/:id/answer/", async ({ request, params }) => {
            const body = (await request.json()) as { outcome: string };
            requests.push({ path: path(request), body });
            return HttpResponse.json({ report: answered(String(params.id), body.outcome) });
        }),
        http.post("*/api/v3/reports/:id/delete-item/", async ({ request, params }) => {
            requests.push({ path: path(request), body: await request.json() });
            return HttpResponse.json({ report: answered(String(params.id), "item_deleted") });
        })
    );
});
afterEach(() => {
    cleanup();
    server.resetHandlers();
    vi.restoreAllMocks();
});

const row = (over: Partial<InboxItemProps> = {}): InboxItemProps => ({
    itemId: 5,
    itemType: 11,
    itemBody: [
        { type: "paragraph", content: [{ type: "text", text: "Somebody reported a message" }] },
        { type: "paragraph", content: [{ type: "text", text: "Please look at it" }] },
    ],
    isRead: false,
    requestStatus: "pending",
    tsSent: "2026-12-24T03:55:43Z",
    itemOptionals: { kind: "content_report", report_id: `r${id}` },
    ...over,
});
const renderCard = (item = row()) =>
    render(
        <CssVarsProvider>
            <InboxReportCard
                allChats={[{ chatId: "ch-1", chatName: "Product · general" }]}
                inboxItem={item}
                myself={{ userId: "u-9", teamId: "t-1" }}
            />
        </CssVarsProvider>
    );
const button = (name: string) => screen.getByRole("button", { name });

describe("the card", () => {
    it("shows who reported what, why, where, by when, and the note", async () => {
        renderCard();
        expect(await screen.findByText("Mika Lund reported a message")).toBeTruthy();
        const card = screen.getByTestId("report-card");
        expect(card.textContent).toContain("Harassment or bullying");
        expect(card.textContent).toContain("Product · general");
        expect(card.textContent).toMatch(/Answer by tomorrow /);
        expect(within(card).getByText("Viktor Hale")).toBeTruthy();
        expect(within(card).getByText("You are useless")).toBeTruthy();
        expect(within(card).getByText("plan.pdf")).toBeTruthy();
        expect(card.textContent?.replace(/[\u2068\u2069]/g, "")).toContain(
            "Mika Lund's note: “Third time this week.”"
        );
    });

    it("shows a reported answer as stored, with where its links go, and the question", async () => {
        reports[`r${id}`] = report(`r${id}`, {
            item: { kind: "assistant_answer", runId: "run-1" },
            reportedPerson: null,
            canDeleteItem: false,
            copy: { question: "Where do I sign in?", text: "[Sign in](https://evil.example/x)" },
        });
        renderCard();
        const card = await screen.findByTestId("report-card");
        expect(within(card).getByText("Genos")).toBeTruthy();
        expect(within(card).getByText("Where do I sign in?")).toBeTruthy();
        expect(within(card).getByText("[Sign in](https://evil.example/x)")).toBeTruthy();
    });

    it.each([
        ["Handled", "handled"],
        ["No action", "kept"],
    ])("%s answers with one tap and leaves a line", async (name, outcome) => {
        renderCard();
        fireEvent.click(await screen.findByRole("button", { name }));
        const line = await screen.findByTestId("report-outcome");
        expect(line.textContent).toBe(`${name} · Sana Okafor`);
        expect(document.activeElement).toBe(line);
        expect(requests.at(-1)).toEqual({
            path: `POST /api/v3/reports/r${id}/answer/`,
            body: { outcome },
        });
        // The row is kept as answered, so it stops counting.
        expect(stored.rows).toMatchObject([
            { itemId: 5, requestStatus: "approved", isRead: true },
        ]);
    });

    it("tells the author by default when it deletes, and not when the box is ticked", async () => {
        renderCard();
        fireEvent.click(await screen.findByRole("button", { name: "Delete message" }));
        const dialog = await screen.findByRole("alertdialog", { name: "Delete this message?" });
        const box = within(dialog).getByRole("checkbox", { name: "Don't tell Viktor Hale" });
        expect(box).toHaveProperty("checked", false);
        expect(dialog.textContent).toContain("not that somebody reported it");
        fireEvent.click(box);
        expect(dialog.textContent).toContain("Viktor Hale is not told.");
        fireEvent.click(box);
        fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
        expect((await screen.findByTestId("report-outcome")).textContent).toBe(
            "Deleted · Sana Okafor"
        );
        expect(requests.at(-1)?.body).toEqual({ tellAuthor: true });
        expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    it("promises nothing about the author when the server does not name one", async () => {
        reports[`r${id}`] = report(`r${id}`, {
            item: { kind: "note_comment", noteType: 1, noteId: 2, commentId: "c-1" },
            reportedPerson: null,
        });
        renderCard();
        fireEvent.click(await screen.findByRole("button", { name: "Delete comment" }));
        const dialog = await screen.findByRole("alertdialog", { name: "Delete this comment?" });
        expect(within(dialog).queryByRole("checkbox")).toBeNull();
        expect(dialog.textContent).not.toMatch(/told/);
    });

    it("offers Delete only when the server says so", async () => {
        reports[`r${id}`] = report(`r${id}`, {
            canDeleteItem: false,
            item: { kind: "person" },
            copy: { name: "Viktor Hale", jobTitle: "QA", customStatus: "", text: "" },
        });
        renderCard();
        expect(await screen.findByText("Mika Lund reported a person")).toBeTruthy();
        expect(button("Handled")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    });

    it("shows the other person's answer when somebody was first", async () => {
        renderCard();
        const handled = await screen.findByRole("button", { name: "Handled" });
        server.use(
            http.post("*/api/v3/reports/:id/answer/", () =>
                HttpResponse.json({ error: "x", code: "already_answered" }, { status: 409 })
            )
        );
        reports[`r${id}`] = answered(`r${id}`, "kept");
        fireEvent.click(handled);
        expect((await screen.findByTestId("report-outcome")).textContent).toBe(
            "No action · Sana Okafor"
        );
        // The row stops waiting here too.
        await waitFor(() => expect(stored.rows).toMatchObject([{ requestStatus: "approved" }]));
    });

    it("opens the rest of a long text", async () => {
        const tall = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(200);
        renderCard();
        const more = await screen.findByRole("button", { name: "Show more" });
        tall.mockRestore();
        fireEvent.click(more);
        expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    });

    it("says so when an answer did not go through", async () => {
        renderCard();
        const handled = await screen.findByRole("button", { name: "Handled" });
        server.use(
            http.post(
                "*/api/v3/reports/:id/answer/",
                () => new HttpResponse(null, { status: 500 })
            )
        );
        fireEvent.click(handled);
        expect((await screen.findByRole("alert")).textContent).toBe(
            "That did not work. Try again."
        );
        expect(button("Handled")).toHaveProperty("disabled", false);
    });

    it("keeps only the stored title when the report cannot be read any more", async () => {
        reports = {};
        renderCard();
        await waitFor(() => expect(requests).toHaveLength(1));
        expect(screen.getByText("Somebody reported a message")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
        await waitFor(() => expect(stored.resyncs).toBe(1));
    });

    it("asks nothing while the switch is off", () => {
        setSafetySwitch(false);
        renderCard();
        expect(screen.getByText("Somebody reported a message")).toBeTruthy();
        expect(screen.queryByRole("button")).toBeNull();
        expect(requests).toEqual([]);
    });
});

describe("the row", () => {
    it("waits until it is answered or taken back", () => {
        expect(isUnreadItem(row({ isRead: true }))).toBe(true);
        expect(isUnreadItem(row({ requestStatus: "approved" }))).toBe(false);
        expect(isUnreadItem(row({ requestStatus: "withdrawn" }))).toBe(false);
    });

    it.each([
        ["content_report_result", "reportResult"],
        ["content_deleted", "contentDeleted"],
    ])("a %s notice has its own name", (kind, labelKey) => {
        expect(pickConfig({ itemType: 0, itemOptionals: { kind } })?.labelKey).toBe(labelKey);
        expect(pickConfig({ itemType: 0, itemOptionals: {} })).toBeUndefined();
    });
});

describe("the time to answer by", () => {
    const now = new Date(2026, 11, 24, 12, 0);
    const at = (h: number) => new Date(2026, 11, 24, h, 5).toISOString();
    it("is a day after the report, in words", () => {
        expect(answerDeadline(at(9), "en", now)).toMatch(/^tomorrow 9:05/);
        expect(answerDeadline(at(9 - 24 + 10), "en", now)).toMatch(/^today 7:05/);
        expect(answerDeadline(at(9 - 24), "en", now)).toBeNull();
    });
});

describe("the list for Genos support", () => {
    const Home = ({ inInbox = [] }: { inInbox?: string[] }) => {
        const [inbox] = useState(() => new Set(inInbox));
        const { list } = useSupportReports(inbox);
        return list ? <SupportReports {...list} /> : <p>none</p>;
    };
    const renderHome = (props = {}) =>
        render(
            <CssVarsProvider>
                <Home {...props} />
            </CssVarsProvider>
        );
    const rows = () => [`s${id}`, `i${id}`].map((r) => report(r, { goesTo: "support" }));

    it("shows them, except those that are in the Inbox already", async () => {
        for (const r of rows()) reports[r.id] = r;
        server.use(
            http.get("*/api/v3/reports/", ({ request }) => {
                requests.push({ path: path(request) });
                return HttpResponse.json({ reports: rows(), nextBefore: null });
            })
        );
        renderHome({ inInbox: [`i${id}`] });
        expect(await screen.findByText("Reports for Genos support")).toBeTruthy();
        expect(await screen.findAllByText("Mika Lund reported a message")).toHaveLength(1);
        expect(requests[0].path).toBe("GET /api/v3/reports/?queue=support&status=open");
        // The team's 24 hours do not concern support.
        expect(screen.queryByText(/Answer by/)).toBeNull();
    });

    it("keeps the way to older ones when the first page is all in the Inbox", async () => {
        for (const r of rows()) reports[r.id] = r;
        server.use(
            http.get("*/api/v3/reports/", ({ request }) => {
                const older = new URL(request.url).searchParams.get("before");
                requests.push({ path: path(request) });
                if (older && requests.length === 2) return new HttpResponse(null, { status: 500 });
                return HttpResponse.json(
                    older
                        ? { reports: [rows()[0]], nextBefore: null }
                        : { reports: [rows()[1]], nextBefore: "p2" }
                );
            })
        );
        renderHome({ inInbox: [`i${id}`] });
        fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
        expect(await screen.findByRole("alert")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Show more" }));
        expect(await screen.findByText("Mika Lund reported a message")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    });

    it("is not there for everybody else, nor asked for while the switch is off", async () => {
        server.use(
            http.get("*/api/v3/reports/", ({ request }) => {
                requests.push({ path: path(request) });
                return HttpResponse.json({ reports: [], nextBefore: null });
            })
        );
        renderHome();
        await waitFor(() => expect(requests).toHaveLength(1));
        expect(screen.getByText("none")).toBeTruthy();
        cleanup();
        setSafetySwitch(false);
        renderHome();
        await new Promise((r) => setTimeout(r, 20));
        expect(requests).toHaveLength(1);
    });
});
