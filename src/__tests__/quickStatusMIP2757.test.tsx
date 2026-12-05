import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GenosReportCard } from "../features/inbox/components/GenosReportCard";
import { parseGenosReportV2 } from "../features/inbox/utils/genosReportV2";
import {
    __resetQuickStatus,
    useChangeStatus,
    useQuickStatus,
} from "../features/tasks/quickStatus/useQuickStatusChange";
import { __resetUndoables, flushUndoables } from "../hooks/common/useUndoableAction";

const patch = vi.fn();
vi.mock("../features/tasks/diagram/services/patchTaskFields", () => ({
    patchTaskFields: (...args: unknown[]) => patch(...args),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../db/services/task-full.service", () => ({
    invalidateCachedFullTask: () => Promise.resolve(),
}));

const loaded = { category: "Open", customStatusId: null };

const mount = () =>
    renderHook(() => ({ change: useChangeStatus(), row: useQuickStatus(7, loaded) }));

const pick = (
    hook: ReturnType<typeof mount>,
    category: string,
    customStatusId: number | null = null
) =>
    act(async () => {
        hook.result.current.change({
            taskId: 7,
            projectId: 1,
            next: { category, customStatusId },
            loaded,
            label: "MIP-7 Fix",
            statusName: category,
        });
    });

beforeEach(() => {
    patch.mockReset().mockResolvedValue({ ok: true });
    __resetQuickStatus();
    __resetUndoables();
});
afterEach(cleanup);

describe("quick status change", () => {
    it("shows the pick at once and writes the project's own status", async () => {
        const hook = mount();
        await pick(hook, "Open", 12);
        expect(hook.result.current.row.shown).toEqual({ category: "Open", customStatusId: 12 });
        expect(patch).toHaveBeenCalledWith(7, { custom_status: 12 }, "t");
    });

    it("puts the old status back when the write is refused", async () => {
        patch.mockResolvedValue({ ok: false, status: 403 });
        const hook = mount();
        await pick(hook, "WIP");
        expect(hook.result.current.row.shown).toEqual(loaded);
        expect(hook.result.current.row.gone).toBe(false);
    });

    it("says a deleted task is gone", async () => {
        patch.mockResolvedValue({ ok: false, status: 404 });
        const hook = mount();
        await pick(hook, "WIP");
        expect(hook.result.current.row.gone).toBe(true);
    });

    it("holds a closing status until the Undo window ends", async () => {
        const hook = mount();
        await pick(hook, "Closed");
        expect(hook.result.current.row.shown.category).toBe("Closed");
        expect(hook.result.current.row.waiting).toBe(true);
        expect(patch).not.toHaveBeenCalled();
        await act(async () => flushUndoables("next"));
        expect(patch).toHaveBeenCalledTimes(1);
        expect(hook.result.current.row.waiting).toBe(false);
    });

    it("sends picks one after another and falls back to the last accepted one", async () => {
        let release: (v: object) => void = () => undefined;
        patch
            .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
            .mockResolvedValueOnce({ ok: false, status: 403 });
        const hook = mount();
        await pick(hook, "WIP");
        await pick(hook, "Blocked");
        expect(patch).toHaveBeenCalledTimes(1);
        await act(async () => release({ ok: true }));
        expect(patch).toHaveBeenCalledTimes(2);
        expect(hook.result.current.row.shown.category).toBe("WIP");
    });

    it("lets a newer answer outrank a saved pick", async () => {
        const before = {};
        const hook = renderHook(
            ({ source }) => ({
                change: useChangeStatus(),
                row: useQuickStatus(7, loaded, source),
            }),
            { initialProps: { source: before } }
        );
        await act(async () => {
            hook.result.current.change({
                taskId: 7,
                projectId: 1,
                next: { category: "WIP", customStatusId: null },
                loaded,
                label: "x",
                statusName: "WIP",
                source: before,
            });
        });
        expect(hook.result.current.row.shown.category).toBe("WIP");
        hook.rerender({ source: {} });
        expect(hook.result.current.row.shown).toEqual(loaded);
    });

    it("gives way to a newer status the list loads", async () => {
        const hook = mount();
        await pick(hook, "WIP");
        const later = renderHook(() =>
            useQuickStatus(7, { category: "Blocked", customStatusId: null })
        );
        expect(later.result.current.shown.category).toBe("Blocked");
    });
});

describe("report rows", () => {
    const card = (item: object) =>
        render(
            <MemoryRouter>
                <GenosReportCard
                    report={
                        parseGenosReportV2({
                            version: 2,
                            title: "t",
                            sections: [
                                { heading: "h", items: [{ text: "x", kind: "task", ...item }] },
                            ],
                        })!
                    }
                />
            </MemoryRouter>
        );
    const task = {
        display_id: "MIP-7",
        title: "Fix",
        status: "Open",
        task_id: 7,
        link: "/workspace/tasks/project/1/task/7",
        project: { id: 1, name: "Genos", code: "MIP" },
    };

    it("makes the status a button beside the row's link, never inside it", () => {
        card(task);
        const button = screen.getByRole("button", { name: "Change status of MIP-7 Fix" });
        expect(button.closest("a")).toBeNull();
        expect(screen.getByRole("link", { name: "MIP-7 Fix" })).toBeTruthy();
    });

    it("keeps a plain label on a task with no id", () => {
        card({ ...task, task_id: undefined });
        expect(screen.queryByRole("button", { name: /Change status/ })).toBeNull();
    });
});
