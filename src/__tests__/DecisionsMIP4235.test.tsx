/**
 * MIP-4235: the Decisions list on the Notes page: the client, the sidebar row, the page's views,
 * filters, rows, "Replaced by", the empty states, and that the address stays with the list.
 */

import { ReactElement } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useNoteRouting } from "../features/notes/common/hooks/useNoteRouting";
import { groupLabel, rowDate } from "../features/notes/decisions/dateGroups";
import {
    Decision,
    decisionNotePath,
    DecisionPage,
    loadDecisions,
} from "../features/notes/decisions/decisionsApi";
import { DecisionsRow } from "../features/notes/decisions/DecisionsRow";
import {
    refreshDecisionsIfLoaded,
    resetDecisions,
} from "../features/notes/decisions/decisionsStore";
import { DecisionsView } from "../features/notes/decisions/DecisionsView";
import type { NoteManagementState } from "../hooks/notes/useNoteManagement";
import type { UserProps } from "../types/admin";
import { forgetPersonsRows } from "../utils/forgetPersonsRows";

const auth = vi.hoisted(() => ({ accessToken: "token-1" }));
vi.mock("../context/authState", () => ({ useAuth: () => auth }));

const get = vi.hoisted(() => vi.fn());
vi.mock("../services/api", () => ({ authApi: () => ({ get }), forgetApiWaiting: () => {} }));

vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => <span /> }));

const note = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("../features/notes/common/services/loadSpecificNote", () => ({
    loadSpecificNote: note.load,
}));
vi.mock("../features/notes/common/services/noteMarkdown", () => ({
    noteBlocksToMarkdown: async () => "- Japan first. Not chosen: English-speaking countries",
}));

const me = { userId: "u1", teamId: "team-1" } as UserProps;

const decision = (noteId: number, extra: Partial<Decision> = {}): Decision => ({
    noteType: "task",
    noteId,
    title: `Decision number ${noteId}`,
    why: "",
    date: new Date().toISOString(),
    decidedBy: null,
    projectId: 3,
    projectName: "Booking app",
    taskId: 40 + noteId,
    taskKey: `BK-${40 + noteId}`,
    replacedBy: null,
    ...extra,
});

const page = (items: Decision[], extra: Partial<DecisionPage> = {}): DecisionPage => ({
    view: "people",
    counts: { people: items.length, ai: 2, all: items.length + 2 },
    total: items.length + 2,
    peopleTotal: items.length,
    projects: [{ projectId: 3, projectName: "Booking app" }],
    items,
    nextOffset: null,
    ...extra,
});

const answer = (data: unknown) => get.mockResolvedValue({ data });

/** The params of the last list read. */
const asked = () => get.mock.calls[get.mock.calls.length - 1][1].params;

const Where = () => <output data-testid="where">{useLocation().pathname}</output>;

const inApp = (ui: ReactElement, path = "/workspace/notes/decisions") =>
    render(
        <CssVarsProvider>
            <MemoryRouter initialEntries={[path]}>
                {ui}
                <Where />
            </MemoryRouter>
        </CssVarsProvider>
    );

const view = (version = 0) => <DecisionsView myself={me} version={version} active />;

const absent = { isAxiosError: true, response: { status: 404 } };

beforeEach(() => {
    get.mockReset();
    note.load.mockReset();
    note.load.mockResolvedValue({ body: [{ type: "paragraph" }] });
    resetDecisions();
    Element.prototype.scrollIntoView = vi.fn();
});

describe("the client", () => {
    it("asks for the team with only the filters that are set", async () => {
        answer(page([]));
        await loadDecisions(me, "token-1", { view: null, projectId: null, query: "  " });
        expect(get.mock.calls[0][0]).toBe("/note/decisions/");
        expect(JSON.parse(JSON.stringify(asked()))).toEqual({ team_id: "team-1" });
    });

    it('answers "absent" for a server without the read, and nothing for a failure', async () => {
        get.mockRejectedValueOnce(absent);
        expect(await loadDecisions(me, "token-1")).toBe("absent");
        get.mockRejectedValueOnce(new Error("offline"));
        expect(await loadDecisions(me, "token-1")).toBeUndefined();
    });

    it("opens a task note on its task and a personal note as a note", () => {
        expect(decisionNotePath(decision(7))).toBe(
            "/workspace/notes/task/project/3/task/47/note/7"
        );
        expect(
            decisionNotePath(decision(8, { noteType: "personal", projectId: null, taskId: null }))
        ).toBe("/workspace/notes/my/8");
    });

    it("heads rows by week, then month", () => {
        const now = new Date(2027, 2, 11, 12);
        const strings = { thisWeek: "This week", earlierIn: "Earlier in {month}" };
        expect(groupLabel(new Date(2027, 2, 8), now, "en", strings)).toBe("This week");
        expect(groupLabel(new Date(2027, 2, 7), now, "en", strings)).toBe("Earlier in March");
        expect(groupLabel(new Date(2027, 1, 2), now, "en", strings)).toBe("February 2027");
        expect(rowDate(new Date(2026, 11, 31), now, "en")).toContain("2026");
        expect(rowDate(new Date(2027, 0, 2), now, "en")).not.toContain("2027");
    });
});

describe("the sidebar row", () => {
    it("shows the people's count and leads to the list", async () => {
        answer(page([decision(1), decision(2)]));
        inApp(<DecisionsRow myself={me} />, "/workspace/notes");
        const row = await screen.findByRole("button", { name: /Decisions/ });
        expect(row.textContent).toContain("2");
        fireEvent.click(row);
        expect(screen.getByTestId("where").textContent).toBe("/workspace/notes/decisions");
    });

    it("is not there against a server without the read", async () => {
        get.mockRejectedValue(absent);
        inApp(<DecisionsRow myself={me} />, "/workspace/notes");
        await waitFor(() => expect(get).toHaveBeenCalled());
        await act(async () => {});
        expect(screen.queryByRole("button")).toBeNull();
        // And the change feed does not ask again.
        get.mockClear();
        await refreshDecisionsIfLoaded(me, "token-1");
        expect(get).not.toHaveBeenCalled();
    });

    it("reads again when the notes changed, once a team was read", async () => {
        answer(page([decision(1)]));
        await refreshDecisionsIfLoaded(me, "token-1");
        expect(get).not.toHaveBeenCalled();
        inApp(<DecisionsRow myself={me} />, "/workspace/notes");
        await screen.findByRole("button", { name: /Decisions/ });
        answer(page([decision(1), decision(2), decision(3)]));
        await act(async () => void (await refreshDecisionsIfLoaded(me, "token-1")));
        expect(screen.getByRole("button").textContent).toContain("3");
    });
});

describe("the list", () => {
    it("says who chose only where the note says", async () => {
        answer(
            page([
                decision(1, {
                    decidedBy: { kind: "person", userId: "u1", name: "Aki" },
                    why: "Shops first.",
                }),
                decision(2, { decidedBy: { kind: "ai", app: "claude" } }),
                decision(3, { decidedBy: { kind: "person", userId: "u2", name: "Mika" } }),
                decision(4),
            ])
        );
        inApp(view());
        await screen.findByText("Decision number 1");
        const rows = document.querySelectorAll("[data-decision]");
        expect(rows[0].textContent).toContain("You");
        expect(rows[0].textContent).toContain("Shops first.");
        expect(rows[0].textContent).toContain("BK-41");
        expect(rows[1].textContent).toContain("Claude");
        expect(rows[2].textContent).toContain("Mika");
        expect(rows[3].textContent).not.toMatch(/You|Claude|A person|AI app/);
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("This week");
    });

    it("keeps the server's first view until one is chosen, and filters on the server", async () => {
        answer(page([decision(1)]));
        inApp(view());
        await screen.findByText("Decision number 1");
        expect(asked().view).toBeUndefined();
        const people = screen.getByRole("radio", { name: "People decided 1" });
        expect(people.getAttribute("aria-checked")).toBe("true");

        answer(page([decision(5)], { view: "ai" }));
        fireEvent.click(screen.getByRole("radio", { name: "AI decided 2" }));
        await screen.findByText("Decision number 5");
        expect(asked().view).toBe("ai");

        fireEvent.change(screen.getByRole("searchbox", { name: "Search decisions" }), {
            target: { value: "japan" },
        });
        await waitFor(() => expect(asked().q).toBe("japan"));
    });

    it("opens a row to the note's words, the note and its task", async () => {
        answer(page([decision(1)]));
        inApp(view());
        const title = await screen.findByText("Decision number 1");
        const row = title.closest("button")!;
        expect(row.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(row);
        expect(row.getAttribute("aria-expanded")).toBe("true");
        await screen.findByText(/Japan first/);
        expect(note.load.mock.calls[0].slice(1, 3)).toEqual([2, 1]);

        fireEvent.click(screen.getByRole("button", { name: "Open BK-41" }));
        expect(screen.getByTestId("where").textContent).toBe("/workspace/tasks/project/3/task/41");
    });

    it("opens the note", async () => {
        answer(page([decision(1)]));
        inApp(view());
        fireEvent.click((await screen.findByText("Decision number 1")).closest("button")!);
        fireEvent.click(screen.getByRole("button", { name: "Open note" }));
        expect(screen.getByTestId("where").textContent).toBe(
            "/workspace/notes/task/project/3/task/41/note/1"
        );
    });

    const replaced = (inPart: boolean) =>
        decision(1, {
            replacedBy: {
                noteType: "task",
                noteId: 2,
                projectId: 3,
                taskId: 42,
                title: "The newer choice",
                inPart,
            },
        });

    it("goes to the replacing row", async () => {
        answer(page([decision(2), replaced(false)]));
        inApp(view());
        expect(await screen.findByText("Replaced by")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "The newer choice" }));
        const target = screen.getByText("Decision number 2").closest("button");
        expect(document.activeElement).toBe(target);
        expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    });

    it("shows everything when the filters hide the replacing row", async () => {
        answer(page([replaced(true)]));
        inApp(view());
        expect(await screen.findByText("Changed in part by")).toBeTruthy();
        answer(page([decision(2), replaced(true)], { view: "all" }));
        fireEvent.click(screen.getByRole("button", { name: "The newer choice" }));
        const newer = await screen.findByText("Decision number 2");
        expect(asked().view).toBe("all");
        await waitFor(() => expect(document.activeElement).toBe(newer.closest("button")));
    });

    it("asks a new person to connect", async () => {
        answer(page([], { total: 0, peopleTotal: 0, view: "all" }));
        inApp(view());
        await screen.findByText("Your decisions, with the reason");
        expect(screen.getByRole("button", { name: "Connect Claude" })).toBeTruthy();
        expect(screen.queryByRole("searchbox")).toBeNull();
    });

    it("offers all of them when a filter finds nothing", async () => {
        answer(page([], { total: 4 }));
        inApp(view());
        await screen.findByText("Nothing here yet");
        answer(page([decision(9)], { view: "all" }));
        fireEvent.click(screen.getByRole("button", { name: "Show all" }));
        await screen.findByText("Decision number 9");
        expect(asked().view).toBe("all");
    });

    it("loads more, and offers a retry when the first read fails", async () => {
        get.mockRejectedValueOnce(new Error("offline"));
        answer(page([decision(1)], { nextOffset: 1 }));
        inApp(view());
        fireEvent.click(await screen.findByRole("button", { name: /Retry|Try again/ }));
        await screen.findByText("Decision number 1");
        answer(page([decision(2)]));
        fireEvent.click(screen.getByRole("button", { name: "Load more" }));
        await screen.findByText("Decision number 2");
        expect(asked().offset).toBe(1);
        expect(screen.getByText("Decision number 1")).toBeTruthy();
    });

    it("shows no older rows under filters whose read failed", async () => {
        answer(page([decision(1)], { nextOffset: 1 }));
        inApp(view());
        await screen.findByText("Decision number 1");
        get.mockRejectedValue(new Error("offline"));
        fireEvent.click(screen.getByRole("radio", { name: "AI decided 2" }));
        // Until the answer is in, "Load more" would ask the new filters at the old offset.
        expect(screen.getByRole("button", { name: "Load more" }).hasAttribute("disabled")).toBe(
            true
        );
        expect(await screen.findByRole("button", { name: /Retry|Try again/ })).toBeTruthy();
        expect(screen.queryByText("Decision number 1")).toBeNull();
    });

    it("keeps more than a hundred loaded rows when the notes change", async () => {
        const many = (from: number, count: number) =>
            Array.from({ length: count }, (_, i) => decision(from + i));
        get.mockImplementation(async (_url, { params }) => {
            const offset = params.offset ?? 0;
            const count = Math.min(params.limit, 150 - offset);
            return {
                data: page(many(offset, count), {
                    nextOffset: offset + count < 150 ? offset + count : null,
                }),
            };
        });
        const tree = (version: number) => (
            <CssVarsProvider>
                <MemoryRouter>{view(version)}</MemoryRouter>
            </CssVarsProvider>
        );
        const { rerender } = render(tree(0));
        await screen.findByText("Decision number 0");
        for (const shown of [100, 150]) {
            fireEvent.click(screen.getByRole("button", { name: "Load more" }));
            await waitFor(() =>
                expect(document.querySelectorAll("[data-decision]")).toHaveLength(shown)
            );
        }
        const reads = get.mock.calls.length;
        rerender(tree(1));
        await waitFor(() => expect(get.mock.calls.length).toBe(reads + 2));
        await act(async () => {});
        expect(document.querySelectorAll("[data-decision]")).toHaveLength(150);
    }, 30000);

    it("reads the count again for the next person after a sign-out", async () => {
        answer(page([decision(1), decision(2)]));
        const first = inApp(<DecisionsRow myself={me} />, "/workspace/notes");
        await screen.findByRole("button", { name: /Decisions/ });
        first.unmount();
        forgetPersonsRows();
        answer(page([decision(3)]));
        inApp(<DecisionsRow myself={me} />, "/workspace/notes");
        const row = await screen.findByRole("button", { name: /Decisions/ });
        expect(row.textContent).toContain("1");
    });
});

describe("the address", () => {
    it("stays with the list while a note is open behind it", () => {
        const useNM = {
            currentNoteType: 1,
            currentMyNote: { noteId: 5 },
            currentTaskNote: null,
            currentChatNote: null,
            clearNoteOpenFailure: vi.fn(),
            teamNoteFolders: [],
            myNoteFolders: [],
        } as unknown as NoteManagementState;
        const { result } = renderHook(
            () => {
                useNoteRouting({ useNM, isActiveRoute: true });
                return useLocation().pathname;
            },
            {
                wrapper: ({ children }) => (
                    <MemoryRouter initialEntries={["/workspace/notes/decisions"]}>
                        {children}
                    </MemoryRouter>
                ),
            }
        );
        expect(result.current).toBe("/workspace/notes/decisions");
    });
});
