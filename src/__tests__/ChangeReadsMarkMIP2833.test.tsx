/**
 * MIP-2833: the AI app's mark on a task history row opens the "why did my agent do this?" card.
 *
 * Pinned: nothing is requested before the card opens; a click opens it and Esc closes it with the
 * focus back on the mark; the viewer's own change lists what the app read (with the count of
 * earlier reads and the privacy footer); a teammate's change lists only links already on the task,
 * with no reads and no count; nothing read or a failed request leaves the plain tooltip text.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChangeReadsMark } from "../features/tasks/components/contents/base/sub/ChangeReadsMark";
import type { ChangeReads } from "../features/tasks/services/loadChangeReads";

const loadChangeReads = vi.fn();
vi.mock("../features/tasks/services/loadChangeReads", () => ({
    loadChangeReads: (...args: unknown[]) => loadChangeReads(...args),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

afterEach(cleanup);
beforeEach(() => loadChangeReads.mockReset());

const SOURCE = { kind: "mcp" as const, name: null, app: "claude" as const };
const HINT = "Made through Claude, a connected AI app, not typed in Genos";

const answer = (over: Partial<ChangeReads>): ChangeReads => ({
    change: { activity_id: 9, app: "claude" },
    read_before: [],
    earlier_in_session: 0,
    anchors: [],
    ...over,
});

const renderMark = (ownRow: boolean) =>
    render(
        <CssVarsProvider>
            <ChangeReadsMark
                activityId={9}
                at="2026-12-06T05:02:00Z"
                ownRow={ownRow}
                source={SOURCE}
                taskId={5}
            />
        </CssVarsProvider>
    );

const mark = () => screen.getByRole("button", { name: "via Claude" });

describe("ChangeReadsMark", () => {
    it("asks for nothing before it is opened, then opens on click", async () => {
        loadChangeReads.mockResolvedValue(answer({}));
        renderMark(true);
        expect(loadChangeReads).not.toHaveBeenCalled();
        expect(mark().getAttribute("aria-haspopup")).toBe("dialog");
        expect(mark().getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(mark());
        expect(mark().getAttribute("aria-expanded")).toBe("true");
        await waitFor(() => expect(loadChangeReads).toHaveBeenCalledWith(5, 9, "tok"));
        expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("closes on Esc and puts the focus back on the mark", async () => {
        loadChangeReads.mockResolvedValue(answer({}));
        renderMark(true);
        fireEvent.click(mark());
        const card = await screen.findByRole("dialog");
        fireEvent.keyDown(card, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(document.activeElement).toBe(mark());
        expect(mark().getAttribute("aria-expanded")).toBe("false");
    });

    it("lists what the app read on the viewer's own change, with the count and the footer", async () => {
        loadChangeReads.mockResolvedValue(
            answer({
                read_before: [
                    {
                        type: "note",
                        note_id: 3,
                        note_type: "task",
                        title: "Decision: ship the beta on Friday",
                        is_decision: true,
                        path: "/workspace/notes/task/project/1/task/5/note/3",
                    },
                    {
                        type: "task",
                        task_id: 7,
                        display_id: "APP-201",
                        title: "Release checklist",
                        path: "/workspace/tasks/project/1/task/7",
                    },
                ],
                earlier_in_session: 12,
            })
        );
        renderMark(true);
        fireEvent.click(mark());
        expect(await screen.findByText("Before this change it had read:")).toBeTruthy();
        const links = screen.getAllByRole("link");
        expect(links.map((a) => a.getAttribute("href"))).toEqual([
            "/workspace/notes/task/project/1/task/5/note/3",
            "/workspace/tasks/project/1/task/7",
        ]);
        expect(screen.getByText("and 12 more items earlier in the session")).toBeTruthy();
        expect(screen.getByText("Only you see what your apps read.")).toBeTruthy();
        expect(screen.getByText(HINT)).toBeTruthy();
    });

    it("shows only the tooltip text when the own change had nothing read", async () => {
        loadChangeReads.mockResolvedValue(answer({ earlier_in_session: 4 }));
        renderMark(true);
        fireEvent.click(mark());
        await waitFor(() => expect(loadChangeReads).toHaveBeenCalled());
        expect(await screen.findByText(HINT)).toBeTruthy();
        expect(screen.queryByText("Before this change it had read:")).toBeNull();
        expect(screen.queryByText(/more item/)).toBeNull();
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("falls back to the tooltip text when the request fails", async () => {
        loadChangeReads.mockResolvedValue(null);
        renderMark(true);
        fireEvent.click(mark());
        await waitFor(() => expect(loadChangeReads).toHaveBeenCalled());
        expect(await screen.findByText(HINT)).toBeTruthy();
        expect(screen.queryByText("Before this change it had read:")).toBeNull();
    });

    it("shows a teammate's change with the task's own links, no reads and no count", async () => {
        loadChangeReads.mockResolvedValue(
            answer({
                // A server that sent reads for someone else's change would still not be shown.
                read_before: [
                    { type: "task", task_id: 7, display_id: "APP-201", title: "Secret read" },
                ],
                earlier_in_session: 12,
                anchors: [
                    {
                        anchor_type: "note",
                        anchor_id: "task:3",
                        title: "Decision: due dates move only after QA",
                        path: "/workspace/notes/task/project/1/task/5/note/3",
                    },
                    {
                        anchor_type: "thread",
                        anchor_id: "t1",
                        title: "mobile-release",
                        path: "/workspace/chat/gm/c1/thread/t1",
                    },
                ],
            })
        );
        renderMark(false);
        fireEvent.click(mark());
        expect(await screen.findByText("On this task:")).toBeTruthy();
        expect(screen.getByText("Thread in mobile-release")).toBeTruthy();
        expect(screen.getByText("Decision: due dates move only after QA")).toBeTruthy();
        expect(screen.queryByText(/Secret read/)).toBeNull();
        expect(screen.queryByText(/more item/)).toBeNull();
        expect(screen.queryByText("Only you see what your apps read.")).toBeNull();
    });
});
