/**
 * Dialogs a person has to ask for are not part of the first load (MIP-3022).
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DIALOGS_OFF_PATH, dialogsOnPath } from "../../scripts/bundleGuard";
import { toast } from "../components/ui/feedback/toastStore";
import { DialogLoadFailed } from "../components/ui/modal/DialogLoadFailed";
import { preloadableLazy, preloadWhenIdle } from "../utils/preloadableLazy";

const root = resolve(__dirname, "../..");

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("the build guard", () => {
    it("names a dialog that is back on the path", () => {
        expect(dialogsOnPath([`${root}/${DIALOGS_OFF_PATH[0]}`, `${root}/src/App.tsx`])).toEqual([
            DIALOGS_OFF_PATH[0],
        ]);
        expect(dialogsOnPath([`${root}/src/App.tsx`])).toEqual([]);
    });

    it("lists files that exist", () => {
        // A renamed dialog would leave the guard watching nothing.
        expect(DIALOGS_OFF_PATH.filter((file) => !existsSync(resolve(root, file)))).toEqual([]);
    });

    it.each([
        "src/features/admin/components/teamDropdown.tsx",
        "src/features/inbox/components/InboxTargetChip.tsx",
        "src/components/layout/MobileAccountSheet.tsx",
        "src/components/layout/HistoryShell.tsx",
        "src/components/layout/MentionGroupModal.tsx",
        "src/features/calendar/components/CalendarEventLinkHost.tsx",
        "src/components/layout/sidebar.tsx",
        "src/components/ui/avatars/UserAvatar.tsx",
    ])("%s does not import one of them statically", (file) => {
        const source = readFileSync(resolve(root, file), "utf8");
        for (const dialog of DIALOGS_OFF_PATH) {
            const name = dialog.split("/").pop()!.replace(".tsx", "");
            expect(source).not.toMatch(new RegExp(`^import (?!type)[^;]*/${name}";`, "m"));
        }
    });
});

type Props = { label: string };
const Fallback = () => <span>loading</span>;
const Failed = () => <span>failed</span>;
const Dialog = ({ label }: Props) => {
    const [clicks, setClicks] = useState(0);
    return (
        <button onClick={() => setClicks(clicks + 1)}>
            {label} {clicks}
        </button>
    );
};

describe("preloadableLazy", () => {
    it("draws a preloaded dialog on the first render, with no fallback", async () => {
        const subject = preloadableLazy<Props>(async () => Dialog, Fallback, Failed);
        await subject.preload();
        render(<subject.Component label="ready" />);
        expect(screen.queryByText("loading")).toBeNull();
        expect(screen.getByRole("button").textContent).toBe("ready 0");
    });

    it("shows the fallback and then the dialog when nothing was preloaded", async () => {
        const subject = preloadableLazy<Props>(async () => Dialog, Fallback, Failed);
        render(<subject.Component label="late" />);
        expect(screen.getByText("loading")).toBeTruthy();
        expect((await screen.findByRole("button")).textContent).toBe("late 0");
    });

    it("keeps the dialog's state when it renders again after the code arrived", async () => {
        const subject = preloadableLazy<Props>(async () => Dialog, Fallback, Failed);
        const view = render(<subject.Component label="first" />);
        await userEvent.click(await screen.findByRole("button"));
        await act(() => subject.preload());
        view.rerender(<subject.Component label="second" />);
        expect(screen.getByRole("button").textContent).toBe("second 1");
    });

    it("keeps a failed fetch inside the dialog's own place", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const subject = preloadableLazy<Props>(
            () => Promise.reject(new Error("gone")),
            Fallback,
            Failed
        );
        render(
            <div>
                <span>the app</span>
                <subject.Component label="never" />
            </div>
        );
        expect(await screen.findByText("failed")).toBeTruthy();
        expect(screen.getByText("the app")).toBeTruthy();
        vi.restoreAllMocks();
    });

    it("does not take a fault inside the dialog for a failed fetch", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const Broken = (): never => {
            throw new Error("a bug in the dialog");
        };
        const subject = preloadableLazy<Props>(async () => Broken, Fallback, Failed);
        await subject.preload();
        expect(() => render(<subject.Component label="x" />)).toThrow("a bug in the dialog");
        expect(screen.queryByText("failed")).toBeNull();
        vi.restoreAllMocks();
    });

    it("a dialog that cannot load says so and closes", async () => {
        const error = vi.spyOn(toast, "error");
        const onClose = vi.fn();
        const view = render(<DialogLoadFailed open={false} onClose={onClose} />);
        expect(onClose).not.toHaveBeenCalled();
        view.rerender(<DialogLoadFailed open onClose={onClose} />);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith("Check your connection, then try again.");
        vi.restoreAllMocks();
    });

    it("does not reject when the code cannot be fetched", async () => {
        const subject = preloadableLazy<Props>(
            () => Promise.reject(new Error("gone")),
            Fallback,
            Failed
        );
        await expect(subject.preload()).resolves.toBeUndefined();
    });
});

describe("preloadWhenIdle", () => {
    it("waits before fetching, and can be called off", () => {
        vi.useFakeTimers();
        const preload = vi.fn();
        preloadWhenIdle(preload, 100)();
        vi.advanceTimersByTime(1000);
        expect(preload).not.toHaveBeenCalled();

        preloadWhenIdle(preload, 100);
        expect(preload).not.toHaveBeenCalled();
        vi.advanceTimersByTime(100);
        vi.runAllTimers();
        expect(preload).toHaveBeenCalledTimes(1);
    });
});
