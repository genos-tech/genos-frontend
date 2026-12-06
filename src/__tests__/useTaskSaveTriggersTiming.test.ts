/**
 * Timing of the attachment trigger in `useTaskSaveTriggers`.
 *
 * It re-sends when the attachment list still holds a never-uploaded file (negative id) and
 * `taskUpdated` is false. It must run only when `taskUpdated` or the attachment list change:
 * a re-render with a new edit-state object (or a new setter function) must not re-run it,
 * and when it does run it must call the LATEST setter.
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useTaskSaveTriggers } from "../hooks/tasks/useTaskSaveTriggers";
import type { TaskEditStateManagement } from "../types/taskEditState";

const pending = [{ attachment_id: -1 }];
const saved = [{ attachment_id: 5 }];

const makeState = (
    over: { taskUpdated?: boolean; attachments?: unknown[]; setTaskUpdated?: () => void } = {}
) =>
    ({
        taskUpdated: over.taskUpdated ?? false,
        taskUpdateSeq: 0,
        tmpCurrentTaskContent: { attachments: over.attachments ?? saved },
        setTaskUpdated: over.setTaskUpdated ?? vi.fn(),
    }) as unknown as TaskEditStateManagement;

describe("useTaskSaveTriggers attachment trigger timing", () => {
    it("does not re-run when only the edit-state object or setter identity changes", () => {
        const first = vi.fn();
        const send = vi.fn().mockResolvedValue(undefined);
        const attachments = pending;
        const { rerender } = renderHook(({ s }) => useTaskSaveTriggers(s, send), {
            initialProps: { s: makeState({ attachments, setTaskUpdated: first }) },
        });
        expect(first).toHaveBeenCalledTimes(1);

        const second = vi.fn();
        rerender({ s: makeState({ attachments, setTaskUpdated: second }) });
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).not.toHaveBeenCalled();
    });

    it("calls the latest setter when the attachment list changes", () => {
        const first = vi.fn();
        const send = vi.fn().mockResolvedValue(undefined);
        const { rerender } = renderHook(({ s }) => useTaskSaveTriggers(s, send), {
            initialProps: { s: makeState({ attachments: saved, setTaskUpdated: first }) },
        });
        expect(first).not.toHaveBeenCalled();

        const second = vi.fn();
        rerender({ s: makeState({ attachments: pending, setTaskUpdated: second }) });
        expect(second).toHaveBeenCalledWith(true);
        expect(first).not.toHaveBeenCalled();
    });

    it("does nothing while taskUpdated is true", () => {
        const setter = vi.fn();
        const send = vi.fn().mockResolvedValue(undefined);
        renderHook(() =>
            useTaskSaveTriggers(
                makeState({ taskUpdated: true, attachments: pending, setTaskUpdated: setter }),
                send
            )
        );
        expect(setter).not.toHaveBeenCalled();
    });
});
