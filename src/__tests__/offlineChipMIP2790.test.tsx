import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OFFLINE_CHIP_DELAY_MS, OfflineChip } from "../components/editors/genos/OfflineChip";

const chip = () => screen.queryByText("Offline, reconnecting…");
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("OfflineChip (MIP-2790)", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("appears only once the drop has lasted the delay", () => {
        const view = render(<OfflineChip status="connected" />);
        view.rerender(<OfflineChip status="disconnected" />);

        wait(OFFLINE_CHIP_DELAY_MS - 1);
        expect(chip()).toBeNull();
        wait(1);
        expect(chip()).toBeInTheDocument();
    });

    it("goes as soon as the connection is back, and a new drop waits again", () => {
        const view = render(<OfflineChip status="disconnected" />);
        wait(OFFLINE_CHIP_DELAY_MS);

        view.rerender(<OfflineChip status="connected" />);
        expect(chip()).toBeNull();

        view.rerender(<OfflineChip status="disconnected" />);
        expect(chip()).toBeNull();
    });

    it("shows nothing for a blip", () => {
        const view = render(<OfflineChip status="disconnected" />);
        wait(500);
        view.rerender(<OfflineChip status="connected" />);
        wait(OFFLINE_CHIP_DELAY_MS);

        expect(chip()).toBeNull();
    });

    it("shows nothing while the first connection is being made", () => {
        render(<OfflineChip status="connecting" />);
        wait(10_000);

        expect(chip()).toBeNull();
    });

    it.each([
        ["unsynced", "Offline, not saved"],
        ["refused", "Not connected"],
    ] as const)(
        "does not say it is reconnecting when stopped: %s (MIP-2826)",
        (stopped, words) => {
            render(<OfflineChip status="disconnected" stopped={stopped} />);
            wait(OFFLINE_CHIP_DELAY_MS);

            expect(screen.getByText(words)).toBeInTheDocument();
            expect(chip()).toBeNull();
        }
    );
});
