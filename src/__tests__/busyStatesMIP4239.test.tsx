/** MIP-4239: actions that wait for the server show it, and cannot be run twice. */
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ModalDeleteNote } from "../features/notes/common/components/ModalDeleteNote";
import { NodeIconButton } from "../features/tasks/diagram/components/nodeParts";
import { useBusyKeys } from "../hooks/common/useBusyKeys";
import { IN_FLIGHT_FAILSAFE_MS, trackOnce, useInFlight } from "../services/pending/inFlightStore";
import { resetPendingForTests } from "../services/pending/pendingStore";

afterEach(() => resetPendingForTests());

const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((res) => {
        resolve = res;
    });
    return { promise, resolve };
};

describe("trackOnce", () => {
    it("runs one call per key and says when one runs", async () => {
        const gate = deferred();
        const start = vi.fn(() => gate.promise);
        const { result } = renderHook(() => useInFlight("note:"));
        let first!: Promise<void>;
        act(() => {
            first = trackOnce("note:a", start);
            void trackOnce("note:a", start);
        });
        expect(start).toHaveBeenCalledTimes(1);
        expect(result.current).toBe(true);
        await act(async () => {
            gate.resolve();
            await first;
        });
        expect(result.current).toBe(false);
    });
});

describe("useBusyKeys", () => {
    it("is busy for the row that was clicked only", async () => {
        const gate = deferred();
        const action = vi.fn(() => gate.promise);
        const { result } = renderHook(() => useBusyKeys());
        act(() => {
            void result.current.run(1, action);
            void result.current.run(1, action);
        });
        expect(action).toHaveBeenCalledTimes(1);
        expect(result.current.isBusy(1)).toBe(true);
        expect(result.current.isBusy(2)).toBe(false);
        await act(async () => gate.resolve());
        expect(result.current.isBusy(1)).toBe(false);
    });
});

describe("the controls", () => {
    it("keeps the note delete dialog up and busy until the server answers", async () => {
        const gate = deferred();
        const onClose = vi.fn();
        const onConfirm = vi.fn(() => gate.promise);
        render(
            <ModalDeleteNote
                hasChildren={false}
                noteTitle="Plan"
                open
                onClose={onClose}
                onConfirm={onConfirm}
            />
        );
        const dialog = screen.getByRole("alertdialog");
        const confirm = dialog.querySelectorAll("button")[1] as HTMLButtonElement;
        await userEvent.click(confirm);
        expect(confirm).toBeDisabled();
        expect(screen.getByRole("progressbar")).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
        await act(async () => gate.resolve());
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it("spins a graph button while its call runs", async () => {
        const gate = deferred();
        const onClick = vi.fn(() => gate.promise);
        render(
            <NodeIconButton label="Add" onClick={onClick}>
                +
            </NodeIconButton>
        );
        const button = screen.getByRole("button", { name: "Add" });
        await userEvent.click(button);
        expect(button).toBeDisabled();
        await act(async () => gate.resolve());
        await waitFor(() => expect(button).toBeEnabled());
    });
});

describe("trackOnce with a call that never answers", () => {
    it("gives the key back after the failsafe", () => {
        vi.useFakeTimers();
        const start = vi.fn(() => new Promise<void>(() => {}));
        void trackOnce("stuck", start);
        vi.advanceTimersByTime(IN_FLIGHT_FAILSAFE_MS);
        void trackOnce("stuck", start);
        expect(start).toHaveBeenCalledTimes(2);
        vi.useRealTimers();
    });
});
