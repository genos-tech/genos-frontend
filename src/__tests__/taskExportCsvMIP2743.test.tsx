/**
 * MIP-2743: "Export tasks as CSV" shows that it works and then what happened.
 *
 * One request at a time per project; the toast goes from "preparing" to "downloaded" (and a file
 * is saved), or to the reason it failed.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastHost } from "../components/ui/feedback/Toast";
import { __resetToasts, toast } from "../components/ui/feedback/toastStore";
import { exportTaskCsv, isSharedFromAnotherTeam } from "../features/tasks/services/taskCsvExport";
import { enFull as en } from "../i18n/locales/en/full";

const get = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get }) }));

const strings = en.tasks.exportCsv;
const run = () =>
    exportTaskCsv({ accessToken: "t", projectId: 7, projectName: "Web / 公開", strings });
const refused = (status: number) => ({ isAxiosError: true, response: { status } });

let saved: string[] = [];

beforeEach(() => {
    saved = [];
    get.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
        this: HTMLAnchorElement
    ) {
        saved.push(this.download);
    });
    render(
        <CssVarsProvider>
            <ToastHost />
        </CssVarsProvider>
    );
});

afterEach(() => {
    cleanup();
    act(() => __resetToasts());
    vi.restoreAllMocks();
});

describe("export tasks as CSV", () => {
    it("says it is preparing, saves the file, then says it was downloaded", async () => {
        let answer: (value: unknown) => void = () => {};
        get.mockReturnValue(new Promise((resolve) => (answer = resolve)));

        let first: Promise<void>;
        await act(async () => {
            first = run();
            void run(); // a second click while the file is being made
        });
        expect(screen.getByText(strings.preparing)).toBeTruthy();
        expect(get).toHaveBeenCalledTimes(1);
        expect(get).toHaveBeenCalledWith("/task/export/", {
            params: { project_id: 7 },
            responseType: "blob",
            suppressErrorToast: true,
        });

        await act(async () => {
            answer({ data: new Blob(["a"]) });
            await first;
        });
        expect(screen.getByText(strings.done)).toBeTruthy();
        expect(screen.queryByText(strings.preparing)).toBeNull();
        expect(saved).toHaveLength(1);
        expect(saved[0]).toMatch(/^Web {3}公開-tasks-\d{8}\.csv$/);
    });

    it.each([
        [429, strings.rateLimited],
        [403, strings.forbidden],
        [500, strings.failed],
    ])("says why on %i, saves nothing, and can be tried again", async (status, message) => {
        get.mockRejectedValue(refused(status));
        await act(run);
        expect(screen.getByText(message)).toBeTruthy();
        expect(saved).toEqual([]);
        await act(run);
        expect(get).toHaveBeenCalledTimes(2);
    });

    it("shows the message again on a second click after it was closed", async () => {
        let answer!: (value: { data: Blob }) => void;
        get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        let first!: Promise<void>;
        await act(async () => {
            first = run();
        });
        await act(async () => toast.dismiss("task-csv-export-7"));
        await act(async () => void run());
        expect(screen.getByText(strings.preparing)).toBeTruthy();
        expect(get).toHaveBeenCalledTimes(1);
        await act(async () => {
            answer({ data: new Blob(["a"]) });
            await first;
        });
    });

    it("knows a shared project from the team's list, when the open one does not say", () => {
        const listed = [{ projectId: 7, isExternal: true }, { projectId: 8 }];
        expect(isSharedFromAnotherTeam({ projectId: 7 }, listed)).toBe(true);
        expect(isSharedFromAnotherTeam({ projectId: 8, isExternal: true }, [])).toBe(true);
        expect(isSharedFromAnotherTeam({ projectId: 8 }, listed)).toBe(false);
    });
});
