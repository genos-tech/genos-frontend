/** MIP-4098: the quiet line under the title of a new task that looks like an older one. */
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SimilarTaskHint } from "../features/tasks/titleHint/SimilarTaskHint";
import { useTitleHintOn } from "../features/tasks/titleHint/titleHintSwitch";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { runtimeConfigService } from "../services/runtimeConfig/runtimeConfigService";

const post = vi.hoisted(() => vi.fn());
vi.mock("../services/api", async (original) => ({
    ...(await original<object>()),
    authApi: () => ({ post }),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));

const OLDER = {
    taskId: 12,
    displayId: "DEMO-12",
    title: "Export the invoice list as CSV",
    status: "Open",
    customStatusId: null,
    isMilestone: false,
};
const open = vi.fn();
const ui = (title: string, projectId: number | null = 7, parentTaskId: number | null = null) => (
    <UrlLinkModalProvider value={{ openModalByHref: open } as never}>
        <SimilarTaskHint
            milestoneId={null}
            parentTaskId={parentTaskId}
            projectId={projectId ?? undefined}
            title={title}
        />
    </UrlLinkModalProvider>
);
const pause = (ms = 500) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const line = () => screen.queryByRole("button");

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    post.mockResolvedValue({ data: { task: OLDER } });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("the hint under a new task's title", () => {
    it("asks once when typing pauses, and opens the older task over the form", async () => {
        const { rerender } = render(ui("CSV exp"));
        await pause(300);
        rerender(ui("CSV export for the invoice list"));
        await pause(300);
        expect(post).not.toHaveBeenCalled();
        await pause(200);
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0].slice(0, 2)).toEqual([
            "/task/titleHint/",
            {
                projectId: 7,
                title: "CSV export for the invoice list",
                parentTaskId: null,
                milestoneId: null,
            },
        ]);
        expect(line()?.textContent).toContain("Looks likeDEMO-12Export the invoice list as CSV");
        fireEvent.click(line()!);
        expect(open).toHaveBeenCalledWith("/workspace/tasks/project/7/task/12");
    });

    it("asks nothing for a very short title, without a project, or for a space typed at the end", async () => {
        const { rerender } = render(ui("CS"));
        await pause();
        rerender(ui("CSV export", null));
        await pause();
        expect(post).not.toHaveBeenCalled();
        rerender(ui("CSV export"));
        await pause();
        rerender(ui("CSV export "));
        await pause();
        expect(post).toHaveBeenCalledTimes(1);
    });

    it("keeps the line until the next answer, and drops it with the title or the project", async () => {
        const { rerender } = render(ui("CSV export for the invoice list"));
        await pause();
        rerender(ui("CSV export for the invoice list, again"));
        expect(line()).not.toBeNull();
        post.mockResolvedValue({ data: { task: null } });
        await pause();
        expect(line()).toBeNull();

        post.mockResolvedValue({ data: { task: OLDER } });
        rerender(ui("CSV export for the invoice list"));
        await pause();
        rerender(ui("CSV export for the invoice list", 8));
        expect(line()).toBeNull();
        await pause();
        expect(line()).not.toBeNull();
        rerender(ui("", 8));
        expect(line()).toBeNull();
    });

    it("drops a late answer to an older title", async () => {
        let late: (v: unknown) => void = () => {};
        post.mockReturnValueOnce(new Promise((resolve) => (late = resolve)));
        const { rerender } = render(ui("CSV export for the invoice list"));
        await pause();
        post.mockResolvedValue({ data: { task: null } });
        rerender(ui("Dark mode for reports"));
        expect(post.mock.calls[0][2].signal.aborted).toBe(true);
        await pause();
        await act(async () => late({ data: { task: OLDER } }));
        expect(line()).toBeNull();
    });

    it("says nothing when the server cannot answer", async () => {
        post.mockRejectedValue(new Error("429"));
        render(ui("CSV export for the invoice list"));
        await pause();
        expect(line()).toBeNull();
        expect(post.mock.calls[0][2].suppressErrorToast).toBe(true);
    });

    it("is off until the runtime config names it", () => {
        const { config } = runtimeConfigService.getSnapshot();
        const on = () => renderHook(() => useTitleHintOn()).result.current;
        expect(on()).toBe(false);
        vi.spyOn(runtimeConfigService, "getSnapshot").mockReturnValue({
            isLoaded: true,
            config: { ...config, task_title_hint: true },
        });
        expect(on()).toBe(true);
    });
});
