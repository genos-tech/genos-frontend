import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMarkTaskDrawn } from "../features/tasks/hooks/useMarkTaskDrawn";
import { listenToPerfMarks, type PerfMark } from "../services/perf/perfMarks";

describe("useMarkTaskDrawn", () => {
    let marks: PerfMark[] = [];
    let stop = () => {};
    const pane = { current: document.createElement("div") };

    beforeEach(() => {
        vi.useFakeTimers({
            toFake: [
                "setTimeout",
                "clearTimeout",
                "requestAnimationFrame",
                "cancelAnimationFrame",
                "performance",
            ],
        });
        marks = [];
        stop = listenToPerfMarks((m) => marks.push(m));
    });

    afterEach(() => {
        stop();
        vi.useRealTimers();
        delete (pane.current as { checkVisibility?: unknown }).checkVisibility;
    });

    const render = (requested: number | null, shown: number | undefined) =>
        renderHook(({ r, s }) => useMarkTaskDrawn(r, s, pane), {
            initialProps: { r: requested, s: shown },
        });

    it("reports once the shown task is the requested one, after a frame", () => {
        const view = render(5, 4);
        vi.advanceTimersByTime(100);
        expect(marks).toEqual([]);

        view.rerender({ r: 5, s: 5 });
        expect(marks).toEqual([]);
        vi.advanceTimersByTime(100);
        expect(marks).toMatchObject([{ type: "drawn", taskId: 5 }]);

        view.rerender({ r: 5, s: 5 });
        vi.advanceTimersByTime(100);
        expect(marks).toHaveLength(1);
    });

    it("says nothing for a task left before it was painted", () => {
        const view = render(5, 5);
        view.rerender({ r: 6, s: 5 });
        vi.advanceTimersByTime(100);
        expect(marks).toEqual([]);
    });

    it("says nothing from a hidden preview", () => {
        (pane.current as { checkVisibility?: () => boolean }).checkVisibility = () => false;
        render(5, 5);
        vi.advanceTimersByTime(100);
        expect(marks).toEqual([]);
    });
});
